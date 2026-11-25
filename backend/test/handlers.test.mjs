// Run with: npm test (from the backend folder)
// DynamoDB and Cognito's key list are replaced with fakes, so nothing here
// touches AWS.

import "./env.mjs";
import test from "node:test";
import assert from "node:assert/strict";

import { db } from "../shared/common.mjs";
import { handler as habits } from "../habits/index.mjs";
import { handler as jobs } from "../jobs/index.mjs";
import { handler as coder } from "../coder/index.mjs";
import { handler as problems } from "../problems/index.mjs";

const ISSUER = process.env.COGNITO_ISSUER;
const CLIENT_ID = process.env.COGNITO_CLIENT_ID;

// ---------- fake API Gateway authorizer ----------
// In AWS the gateway checks the token and passes the claims to the Lambda.

function makeClaims(overrides = {}) {
  return {
    sub: "user-1",
    iss: ISSUER,
    client_id: CLIENT_ID,
    token_use: "access",
    ...overrides,
  };
}
// ---------- fake DynamoDB ----------

let sent = [];
let sendError = null;
let sendResult = {};

db.send = async (command) => {
  sent.push(command);
  if (sendError !== null) {
    throw sendError;
  }
  return sendResult;
};

test.beforeEach(() => {
  sent = [];
  sendError = null;
  sendResult = {};
});

function conditionFailure() {
  const err = new Error("condition failed");
  err.name = "ConditionalCheckFailedException";
  return err;
}

function call(fn, method, { claims = makeClaims(), params, body } = {}) {
  return fn({
    requestContext: {
      http: { method },
      authorizer: claims === null ? undefined : { jwt: { claims } },
    },
    pathParameters: params,
    body: body === undefined ? undefined : JSON.stringify(body),
  });
}

function parse(response) {
  return JSON.parse(response.body);
}

// ---------- sign-in checks (same code for every service) ----------

test("rejects requests without gateway claims", async () => {
  const response = await call(jobs, "GET", { claims: null });
  assert.equal(response.statusCode, 401);
  assert.equal(sent.length, 0);
});

test("rejects wrong-app, non-access and wrong-issuer tokens", async () => {
  const cases = [
    [{ client_id: "someone-elses-app" }, "bad audience"],
    [{ token_use: "id" }, "bad token use"],
    [{ iss: "https://evil.example.com" }, "bad issuer"],
  ];
  for (const [change, message] of cases) {
    const response = await call(coder, "GET", { claims: makeClaims(change) });
    assert.equal(response.statusCode, 401);
    assert.equal(parse(response).message, message);
  }
  assert.equal(sent.length, 0);
});

test("answers CORS preflight without claims", async () => {
  const response = await call(habits, "OPTIONS", { claims: null });
  assert.equal(response.statusCode, 200);
});

test("a valid token lists only that user's rows", async () => {
  sendResult = { Items: [] };
  const response = await call(jobs, "GET", {
    claims: makeClaims({ sub: "user-42" }),
  });
  assert.equal(response.statusCode, 200);
  assert.equal(sent[0].input.ExpressionAttributeValues[":u"].S, "user-42");
});

// ---------- jobs ----------

test("jobs: creates a job for the signed-in user, ignoring any userId in the body", async () => {
  const response = await call(jobs, "POST", {
    body: { userId: "someone-else", jobId: "job-7", company: " Acme ", role: "Intern" },
  });
  assert.equal(response.statusCode, 201);
  const item = sent[0].input.Item;
  assert.equal(item.userId.S, "user-1");
  assert.equal(item.jobId.S, "job-7");
  assert.equal(item.company.S, "Acme");
  assert.equal(item.status.S, "saved");
});

test("jobs: rejects bad input", async () => {
  const bad = [
    { company: "", role: "" },
    { company: "Acme", status: "hired" },
    { company: "x".repeat(201) },
    { company: "Acme", jobId: "../etc" },
  ];
  for (const body of bad) {
    const response = await call(jobs, "POST", { body });
    assert.equal(response.statusCode, 400, JSON.stringify(body));
  }
  assert.equal(sent.length, 0);
});

test("jobs: update changes only the sent fields", async () => {
  const response = await call(jobs, "PATCH", {
    params: { jobId: "job-7" },
    body: { status: "offer", userId: "someone-else", extra: "ignored" },
  });
  assert.equal(response.statusCode, 200);
  const input = sent[0].input;
  assert.equal(input.Key.userId.S, "user-1");
  assert.equal(input.UpdateExpression, "SET #status = :status");
});

test("jobs: updating a missing job is a 404, and a bad status a 400", async () => {
  sendError = conditionFailure();
  const missing = await call(jobs, "PATCH", {
    params: { jobId: "nope" },
    body: { company: "Acme" },
  });
  assert.equal(missing.statusCode, 404);

  const invalid = await call(jobs, "PATCH", {
    params: { jobId: "job-7" },
    body: { status: "hired" },
  });
  assert.equal(invalid.statusCode, 400);
});

test("jobs: delete only touches the signed-in user's row", async () => {
  const response = await call(jobs, "DELETE", { params: { jobId: "job-7" } });
  assert.equal(response.statusCode, 200);
  assert.equal(sent[0].input.Key.userId.S, "user-1");
});

test("jobs: unexpected database errors become a 500 without details", async () => {
  sendError = new Error("secret internal detail");
  const response = await call(jobs, "GET");
  assert.equal(response.statusCode, 500);
  assert.equal(parse(response).message, "server error");
});

// ---------- coder ----------

test("coder: saves code and solved status", async () => {
  const response = await call(coder, "PATCH", {
    params: { problemId: "two-sum" },
    body: { code: "function twoSum() {}", solved: true },
  });
  assert.equal(response.statusCode, 200);
  const input = sent[0].input;
  assert.equal(input.Key.userId.S, "user-1");
  assert.equal(input.Key.problemId.S, "two-sum");
  assert.equal(input.ExpressionAttributeValues[":solved"].BOOL, true);
});

test("coder: rejects bad input", async () => {
  const bad = [
    [{ problemId: "../x" }, { code: "a" }],
    [{ problemId: "two-sum" }, { code: "a".repeat(50001) }],
    [{ problemId: "two-sum" }, { code: 5 }],
    [{ problemId: "two-sum" }, { solved: "yes" }],
    [{ problemId: "two-sum" }, {}],
  ];
  for (const [params, body] of bad) {
    const response = await call(coder, "PATCH", { params, body });
    assert.equal(response.statusCode, 400, JSON.stringify([params, body]));
  }
  assert.equal(sent.length, 0);
});

test("coder: lists saved progress", async () => {
  sendResult = {
    Items: [
      {
        userId: { S: "user-1" },
        problemId: { S: "two-sum" },
        code: { S: "x" },
        solved: { BOOL: true },
      },
    ],
  };
  const response = await call(coder, "GET");
  assert.deepEqual(parse(response), [
    { problemId: "two-sum", code: "x", solved: true },
  ]);
});

// ---------- habits ----------

test("habits: ticking and unticking a day", async () => {
  const on = await call(habits, "PATCH", {
    params: { habitId: "h1", date: "2026-11-16" },
    body: { done: true },
  });
  assert.equal(on.statusCode, 200);
  assert.equal(sent[0].input.UpdateExpression, "SET #checks.#day = :yes");

  const off = await call(habits, "PATCH", {
    params: { habitId: "h1", date: "2026-11-16" },
    body: { done: false },
  });
  assert.equal(off.statusCode, 200);
  assert.equal(sent[1].input.UpdateExpression, "REMOVE #checks.#day");
});

test("habits: rejects bad dates and missing habits", async () => {
  const badDate = await call(habits, "PATCH", {
    params: { habitId: "h1", date: "2026-11-16; DROP" },
    body: { done: true },
  });
  assert.equal(badDate.statusCode, 400);

  sendError = conditionFailure();
  const missing = await call(habits, "PATCH", {
    params: { habitId: "gone", date: "2026-11-16" },
    body: { done: true },
  });
  assert.equal(missing.statusCode, 404);
});

test("habits: creating twice gives 409", async () => {
  sendError = conditionFailure();
  const response = await call(habits, "POST", {
    body: { habitId: "h1", name: "Read" },
  });
  assert.equal(response.statusCode, 409);
});

// ---------- problems ----------

test("problems: needs a login like everything else", async () => {
  const response = await call(problems, "GET", { claims: null });
  assert.equal(response.statusCode, 401);
  assert.equal(sent.length, 0);
});

test("problems: lists short summaries in order", async () => {
  sendResult = {
    Items: [
      {
        problemId: { S: "second" },
        order: { N: "2" },
        title: { S: "Second" },
        difficulty: { S: "Easy" },
        tags: { L: [{ S: "Array" }] },
      },
      {
        problemId: { S: "first" },
        order: { N: "1" },
        title: { S: "First" },
        difficulty: { S: "Hard" },
        tags: { L: [] },
      },
    ],
  };
  const response = await call(problems, "GET");
  assert.equal(response.statusCode, 200);
  assert.deepEqual(
    parse(response).map((item) => item.problemId),
    ["first", "second"],
  );
  // Only the summary fields are requested, not the whole problem.
  assert.match(sent[0].input.ProjectionExpression, /title/);
  assert.doesNotMatch(sent[0].input.ProjectionExpression, /tests/);
});

test("problems: returns one whole problem, 404 if missing, 400 if the id is bad", async () => {
  sendResult = {
    Item: {
      problemId: { S: "two-sum" },
      title: { S: "Two Sum" },
      tests: { L: [{ M: { args: { L: [{ N: "1" }] }, expected: { N: "1" } } }] },
    },
  };
  const found = await call(problems, "GET", { params: { problemId: "two-sum" } });
  assert.equal(found.statusCode, 200);
  assert.equal(parse(found).tests[0].expected, 1);
  assert.equal(sent[0].input.Key.problemId.S, "two-sum");

  sendResult = {};
  const missing = await call(problems, "GET", { params: { problemId: "nope" } });
  assert.equal(missing.statusCode, 404);

  const bad = await call(problems, "GET", { params: { problemId: "../x" } });
  assert.equal(bad.statusCode, 400);
});

test("problems: cannot be changed through the API", async () => {
  const response = await call(problems, "POST", { body: { title: "x" } });
  assert.equal(response.statusCode, 400);
  assert.equal(sent.length, 0);
});
