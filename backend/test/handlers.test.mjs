

import "./env.mjs";
import test from "node:test";
import assert from "node:assert/strict";

import { db } from "../shared/common.mjs";
import { handler as habits } from "../habits/index.mjs";
import { handler as jobs } from "../jobs/index.mjs";
import { handler as budget } from "../budget/index.mjs";
import { handler as coder } from "../coder/index.mjs";
import { handler as problems } from "../problems/index.mjs";

const ISSUER = process.env.COGNITO_ISSUER;
const CLIENT_ID = process.env.COGNITO_CLIENT_ID;

function makeClaims(overrides = {}) {
  return {
    sub: "user-1",
    iss: ISSUER,
    client_id: CLIENT_ID,
    token_use: "access",
    ...overrides
  };
}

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

function call(fn, method, { claims = makeClaims(), params, body, path = "" } = {}) {
  return fn({
    rawPath: path,
    requestContext: {
      http: { method, path },
      authorizer: claims === null ? undefined : { jwt: { claims } }
    },
    pathParameters: params,
    body: body === undefined ? undefined : JSON.stringify(body)
  });
}

function parse(response) {
  return JSON.parse(response.body);
}

test("rejects requests without gateway claims", async () => {
  const response = await call(jobs, "GET", { claims: null });
  assert.equal(response.statusCode, 401);
  assert.equal(sent.length, 0);
});

test("rejects wrong-app, non-access and wrong-issuer tokens", async () => {
  const cases = [
  [{ client_id: "someone-elses-app" }, "bad audience"],
  [{ token_use: "id" }, "bad token use"],
  [{ iss: "https://evil.example.com" }, "bad issuer"]];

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
    claims: makeClaims({ sub: "user-42" })
  });
  assert.equal(response.statusCode, 200);
  assert.equal(sent[0].input.ExpressionAttributeValues[":u"].S, "user-42");
});

test("jobs: creates a job for the signed-in user, ignoring any userId in the body", async () => {
  const response = await call(jobs, "POST", {
    body: { userId: "someone-else", jobId: "job-7", company: " Acme ", role: "Intern" }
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
  { company: "Acme", jobId: "../etc" }];

  for (const body of bad) {
    const response = await call(jobs, "POST", { body });
    assert.equal(response.statusCode, 400, JSON.stringify(body));
  }
  assert.equal(sent.length, 0);
});

test("jobs: update changes only the sent fields", async () => {
  const response = await call(jobs, "PATCH", {
    params: { jobId: "job-7" },
    body: { status: "offer", userId: "someone-else", extra: "ignored" }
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
    body: { company: "Acme" }
  });
  assert.equal(missing.statusCode, 404);

  const invalid = await call(jobs, "PATCH", {
    params: { jobId: "job-7" },
    body: { status: "hired" }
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

test("budget: creates a category for the signed-in user", async () => {
  const response = await call(budget, "POST", {
    path: "/budget/categories",
    body: { userId: "someone-else", itemId: "cat-7", name: " Rent ", budget: 1200 }
  });
  assert.equal(response.statusCode, 201);
  const item = sent[0].input.Item;
  assert.equal(item.userId.S, "user-1");
  assert.equal(item.itemId.S, "cat-7");
  assert.equal(item.type.S, "category");
  assert.equal(item.name.S, "Rent");
  assert.equal(item.budget.N, "1200");
});

test("budget: creates an expense under a category", async () => {
  const response = await call(budget, "POST", {
    path: "/budget/expenses",
    body: {
      itemId: "exp-7",
      categoryId: "cat-7",
      amount: 42.5,
      date: "2026-11-20",
      note: " groceries "
    }
  });
  assert.equal(response.statusCode, 201);
  const item = sent[0].input.Item;
  assert.equal(item.type.S, "expense");
  assert.equal(item.categoryId.S, "cat-7");
  assert.equal(item.amount.N, "42.5");
  assert.equal(item.date.S, "2026-11-20");
  assert.equal(item.note.S, "groceries");
});

test("budget: rejects bad category and expense input", async () => {
  const badCategories = [
  { name: "" },
  { name: "x".repeat(201) },
  { name: "Rent", budget: -1 },
  { name: "Rent", itemId: "exp-1" }];

  for (const body of badCategories) {
    const response = await call(budget, "POST", {
      path: "/budget/categories",
      body
    });
    assert.equal(response.statusCode, 400, JSON.stringify(body));
  }

  const badExpenses = [
  { categoryId: "cat-1", amount: 0, date: "2026-11-20" },
  { categoryId: "cat-1", amount: 5, date: "11-20-2026" },
  { categoryId: "job-1", amount: 5, date: "2026-11-20" },
  { amount: 5, date: "2026-11-20" }];

  for (const body of badExpenses) {
    const response = await call(budget, "POST", {
      path: "/budget/expenses",
      body
    });
    assert.equal(response.statusCode, 400, JSON.stringify(body));
  }
  assert.equal(sent.length, 0);
});

test("budget: update changes only the sent fields", async () => {
  const response = await call(budget, "PATCH", {
    path: "/budget/categories/cat-7",
    params: { itemId: "cat-7" },
    body: { budget: 900, userId: "someone-else", extra: "ignored" }
  });
  assert.equal(response.statusCode, 200);
  const input = sent[0].input;
  assert.equal(input.Key.userId.S, "user-1");
  assert.equal(input.UpdateExpression, "SET #budget = :budget");
});

test("budget: updating a missing item is a 404", async () => {
  sendError = conditionFailure();
  const missing = await call(budget, "PATCH", {
    path: "/budget/expenses/exp-missing",
    params: { itemId: "exp-missing" },
    body: { amount: 10 }
  });
  assert.equal(missing.statusCode, 404);
});

test("budget: delete only touches the signed-in user's row", async () => {
  const response = await call(budget, "DELETE", {
    path: "/budget/expenses/exp-7",
    params: { itemId: "exp-7" }
  });
  assert.equal(response.statusCode, 200);
  assert.equal(sent[0].input.Key.userId.S, "user-1");
  assert.equal(sent[0].input.Key.itemId.S, "exp-7");
});

test("budget: lists all items for the signed-in user", async () => {
  sendResult = {
    Items: [
    {
      userId: { S: "user-1" },
      itemId: { S: "cat-1" },
      type: { S: "category" },
      name: { S: "Rent" },
      budget: { N: "1000" }
    }]

  };
  const response = await call(budget, "GET", { path: "/budget" });
  assert.equal(response.statusCode, 200);
  assert.deepEqual(parse(response), [
  {
    userId: "user-1",
    itemId: "cat-1",
    type: "category",
    name: "Rent",
    budget: 1000
  }]
  );
  assert.equal(sent[0].input.ExpressionAttributeValues[":u"].S, "user-1");
});

test("coder: saves code and solved status", async () => {
  const response = await call(coder, "PATCH", {
    params: { problemId: "two-sum" },
    body: { code: "function twoSum() {}", solved: true }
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
  [{ problemId: "two-sum" }, {}]];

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
      solved: { BOOL: true }
    }]

  };
  const response = await call(coder, "GET");
  assert.deepEqual(parse(response), [
  { problemId: "two-sum", code: "x", solved: true }]
  );
});

test("habits: ticking and unticking a day", async () => {
  const on = await call(habits, "PATCH", {
    params: { habitId: "h1", date: "2026-11-16" },
    body: { done: true }
  });
  assert.equal(on.statusCode, 200);
  assert.equal(sent[0].input.UpdateExpression, "SET #checks.#day = :yes");

  const off = await call(habits, "PATCH", {
    params: { habitId: "h1", date: "2026-11-16" },
    body: { done: false }
  });
  assert.equal(off.statusCode, 200);
  assert.equal(sent[1].input.UpdateExpression, "REMOVE #checks.#day");
});

test("habits: rejects bad dates and missing habits", async () => {
  const badDate = await call(habits, "PATCH", {
    params: { habitId: "h1", date: "2026-11-16; DROP" },
    body: { done: true }
  });
  assert.equal(badDate.statusCode, 400);

  sendError = conditionFailure();
  const missing = await call(habits, "PATCH", {
    params: { habitId: "gone", date: "2026-11-16" },
    body: { done: true }
  });
  assert.equal(missing.statusCode, 404);
});

test("habits: creating twice gives 409", async () => {
  sendError = conditionFailure();
  const response = await call(habits, "POST", {
    body: { habitId: "h1", name: "Read" }
  });
  assert.equal(response.statusCode, 409);
});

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
      tags: { L: [{ S: "Array" }] }
    },
    {
      problemId: { S: "first" },
      order: { N: "1" },
      title: { S: "First" },
      difficulty: { S: "Hard" },
      tags: { L: [] }
    }]

  };
  const response = await call(problems, "GET");
  assert.equal(response.statusCode, 200);
  assert.deepEqual(
    parse(response).map((item) => item.problemId),
    ["first", "second"]
  );

  assert.match(sent[0].input.ProjectionExpression, /title/);
  assert.doesNotMatch(sent[0].input.ProjectionExpression, /tests/);
});

test("problems: returns one whole problem, 404 if missing, 400 if the id is bad", async () => {
  sendResult = {
    Item: {
      problemId: { S: "two-sum" },
      title: { S: "Two Sum" },
      tests: { L: [{ M: { args: { L: [{ N: "1" }] }, expected: { N: "1" } } }] }
    }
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
