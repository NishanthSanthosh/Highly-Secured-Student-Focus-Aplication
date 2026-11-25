// Run with: npm test (from the backend folder)
// DynamoDB and Bedrock are replaced with fakes, so nothing here touches AWS.

import "./env.mjs";
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "fs";
import { marshall, unmarshall } from "@aws-sdk/util-dynamodb";

import { db } from "../shared/common.mjs";
import { handler as tutor, bedrock, LIMITS } from "../tutor/index.mjs";
import { handler as problems } from "../problems/index.mjs";

const stored = JSON.parse(
  readFileSync(new URL("../problems/data/problems.json", import.meta.url), "utf8"),
);
const HIDDEN = "SECRET-HIDDEN-ANSWER";
const problem = structuredClone(stored[0]);
problem.tests[problem.tests.length - 1].expected = HIDDEN;

function claims(overrides = {}) {
  return {
    sub: "user-1",
    iss: process.env.COGNITO_ISSUER,
    client_id: process.env.COGNITO_CLIENT_ID,
    token_use: "access",
    ...overrides,
  };
}

// ---------- fake DynamoDB ----------

let chats;
let counters;
let dbCalls;

function conditionFailure() {
  const err = new Error("condition failed");
  err.name = "ConditionalCheckFailedException";
  return err;
}

db.send = async (command) => {
  const kind = command.constructor.name;
  const input = command.input;
  dbCalls.push({ kind, input });
  const key = input.Key === undefined ? undefined : unmarshall(input.Key);

  if (input.TableName === "student-focus-problems") {
    return key.problemId === problem.problemId
      ? { Item: marshall(problem, { removeUndefinedValues: true }) }
      : {};
  }

  if (kind === "GetItemCommand") {
    const item = chats.get(`${key.userId}|${key.problemId}`);
    return item === undefined ? {} : { Item: marshall(item) };
  }
  if (kind === "DeleteItemCommand") {
    chats.delete(`${key.userId}|${key.problemId}`);
    return {};
  }
  if (kind === "UpdateItemCommand") {
    const values = unmarshall(input.ExpressionAttributeValues);
    if (key.problemId.startsWith("rate#")) {
      const id = `${key.userId}|${key.problemId}`;
      const asked = counters.get(id) || 0;
      if (asked >= values[":max"]) {
        throw conditionFailure();
      }
      counters.set(id, asked + 1);
      return {};
    }
    chats.set(`${key.userId}|${key.problemId}`, {
      ...key,
      messages: values[":m"],
      expiresAt: values[":e"],
    });
    return {};
  }
  throw new Error(`unexpected ${kind}`);
};

// ---------- fake Bedrock ----------

let modelCalls;
let modelAnswer;
let modelError;

bedrock.send = async (command) => {
  modelCalls.push(command.input);
  if (modelError !== null) {
    throw modelError;
  }
  return { output: { message: { content: [{ text: modelAnswer }] } } };
};

test.beforeEach(() => {
  chats = new Map();
  counters = new Map();
  dbCalls = [];
  modelCalls = [];
  modelAnswer = "Try thinking about what you need to remember.";
  modelError = null;
});

function call(method, { id = problem.problemId, body, claim = claims() } = {}) {
  return tutor({
    requestContext: {
      http: { method },
      authorizer: claim === null ? undefined : { jwt: { claims: claim } },
    },
    pathParameters: { problemId: id },
    body: body === undefined ? undefined : JSON.stringify(body),
  });
}

function parse(response) {
  return JSON.parse(response.body);
}

// ---------- access ----------

test("tutor: refuses requests without gateway claims", async () => {
  const response = await call("POST", { body: { message: "hi" }, claim: null });
  assert.equal(response.statusCode, 401);
  assert.equal(modelCalls.length, 0);
});

test("tutor: rejects a bad problem id", async () => {
  const response = await call("POST", { id: "../x", body: { message: "hi" } });
  assert.equal(response.statusCode, 400);
  assert.equal(modelCalls.length, 0);
});

test("tutor: unknown problem is 404 and costs nothing", async () => {
  const response = await call("POST", { id: "no-such-problem", body: { message: "hi" } });
  assert.equal(response.statusCode, 404);
  assert.equal(modelCalls.length, 0);
  assert.equal(counters.size, 0);
});

// ---------- input checks ----------

test("tutor: rejects bad input before calling the model", async () => {
  const bad = [
    {},
    { message: "   " },
    { message: "x".repeat(LIMITS.message + 1) },
    { message: "hi", code: 5 },
    { message: "hi", code: "x".repeat(LIMITS.code + 1) },
    { message: "hi", lastRun: "failed" },
    { message: "hi", lastRun: { status: 7 } },
    { message: "hi", lastRun: { status: "Accepted", passed: -1 } },
  ];
  for (const body of bad) {
    const response = await call("POST", { body });
    assert.equal(response.statusCode, 400, JSON.stringify(body).slice(0, 80));
  }
  assert.equal(modelCalls.length, 0);
  assert.equal(counters.size, 0);
});

// ---------- answering ----------

test("tutor: answers, saves the exchange and returns the reply", async () => {
  const response = await call("POST", {
    body: { message: "How do I start?" },
  });
  assert.equal(response.statusCode, 200);
  assert.equal(parse(response).reply.role, "assistant");
  assert.equal(parse(response).reply.text, modelAnswer);

  const saved = chats.get("user-1|two-sum").messages;
  assert.deepEqual(
    saved.map((m) => m.role),
    ["user", "assistant"],
  );
  assert.equal(saved[0].text, "How do I start?");
  assert.ok(chats.get("user-1|two-sum").expiresAt > Date.now() / 1000);
});

test("tutor: the prompt uses the database problem and its notes but never hidden tests", async () => {
  await call("POST", { body: { message: "hint please" } });
  const system = modelCalls[0].system[0].text;
  assert.ok(system.includes(problem.title));
  assert.ok(system.includes(problem.approach[0]));
  assert.ok(system.includes(problem.awsNotes[0]));
  assert.equal(system.includes(HIDDEN), false);
  assert.equal(JSON.stringify(modelCalls[0]).includes(HIDDEN), false);
});

test("tutor: the student's code and latest run go to the model as untrusted context", async () => {
  await call("POST", {
    body: {
      message: "why does this fail?",
      code: "function twoSum() { return []; }",
      lastRun: { status: "Wrong Answer", passed: 1, total: 3, detail: "Expected [0,1]" },
    },
  });
  const turn = modelCalls[0].messages.at(-1).content[0].text;
  assert.ok(turn.includes("why does this fail?"));
  assert.ok(turn.includes("function twoSum()"));
  assert.ok(turn.includes("Wrong Answer"));
  assert.ok(turn.includes("1 of 3"));
  assert.ok(modelCalls[0].modelId === process.env.BEDROCK_MODEL_ID);
  assert.equal(modelCalls[0].inferenceConfig.maxTokens, LIMITS.maxTokens);
});

test("tutor: a later question includes recent history, trimmed and starting with the student", async () => {
  const messages = [];
  for (let i = 0; i < 15; i += 1) {
    messages.push({ role: "user", text: `q${i}`, at: 1 });
    messages.push({ role: "assistant", text: `a${i}`, at: 1 });
  }
  chats.set("user-1|two-sum", { userId: "user-1", problemId: "two-sum", messages });

  await call("POST", { body: { message: "next" } });
  const sent = modelCalls[0].messages;
  assert.equal(sent.length, LIMITS.historyTurns * 2 + 1);
  assert.equal(sent[0].role, "user");
  assert.equal(sent[0].content[0].text, "q5");
  assert.equal(sent.at(-1).content[0].text, "next");
  for (let i = 1; i < sent.length; i += 1) {
    assert.notEqual(sent[i].role, sent[i - 1].role);
  }
});

test("tutor: stored chat is capped and still starts with the student", async () => {
  const messages = [];
  for (let i = 0; i < 40; i += 1) {
    messages.push({ role: "user", text: `q${i}`, at: 1 });
    messages.push({ role: "assistant", text: `a${i}`, at: 1 });
  }
  chats.set("user-1|two-sum", { userId: "user-1", problemId: "two-sum", messages });

  await call("POST", { body: { message: "one more" } });
  const kept = chats.get("user-1|two-sum").messages;
  assert.ok(kept.length <= LIMITS.storedMessages);
  assert.equal(kept[0].role, "user");
  assert.equal(kept.at(-2).text, "one more");
});

test("tutor: chats are kept per student", async () => {
  await call("POST", { body: { message: "mine" }, claim: claims({ sub: "user-1" }) });
  await call("POST", { body: { message: "theirs" }, claim: claims({ sub: "user-2" }) });

  const first = parse(await call("GET", { claim: claims({ sub: "user-1" }) }));
  const second = parse(await call("GET", { claim: claims({ sub: "user-2" }) }));
  assert.equal(first.messages[0].text, "mine");
  assert.equal(second.messages[0].text, "theirs");
});

// ---------- limits and failures ----------

test("tutor: stops after the hourly allowance without calling the model", async () => {
  for (let i = 0; i < LIMITS.perHour; i += 1) {
    const response = await call("POST", { body: { message: `q${i}` } });
    assert.equal(response.statusCode, 200);
  }
  const before = modelCalls.length;
  const response = await call("POST", { body: { message: "one too many" } });
  assert.equal(response.statusCode, 429);
  assert.equal(modelCalls.length, before);
});

test("tutor: model errors give a safe message and save nothing", async () => {
  modelError = Object.assign(new Error("secret internal detail"), {
    name: "ThrottlingException",
  });
  let response = await call("POST", { body: { message: "hi" } });
  assert.equal(response.statusCode, 429);

  modelError = new Error("secret internal detail");
  response = await call("POST", { body: { message: "hi" } });
  assert.equal(response.statusCode, 502);
  assert.equal(response.body.includes("secret"), false);

  modelError = null;
  modelAnswer = "   ";
  response = await call("POST", { body: { message: "hi" } });
  assert.equal(response.statusCode, 502);

  assert.equal(chats.size, 0);
});

// ---------- reading and clearing ----------

test("tutor: GET returns the saved chat and DELETE clears it", async () => {
  assert.deepEqual(parse(await call("GET")).messages, []);
  await call("POST", { body: { message: "hello" } });
  assert.equal(parse(await call("GET")).messages.length, 2);

  const cleared = await call("DELETE");
  assert.equal(cleared.statusCode, 200);
  assert.deepEqual(parse(await call("GET")).messages, []);
});

// ---------- the problems service keeps the tutor notes private ----------

test("problems: the student-facing problem has no tutor notes", async () => {
  const response = await problems({
    requestContext: {
      http: { method: "GET" },
      authorizer: { jwt: { claims: claims() } },
    },
    pathParameters: { problemId: problem.problemId },
  });
  assert.equal(response.statusCode, 200);
  const body = parse(response);
  assert.equal(body.approach, undefined);
  assert.equal(body.awsNotes, undefined);
  assert.equal(body.title, problem.title);
});
