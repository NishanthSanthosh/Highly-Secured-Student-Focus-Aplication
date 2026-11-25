// Checks the problem data file that gets loaded into the database.

import test from "node:test";
import assert from "node:assert/strict";
import { readProblems, checkProblem } from "../problems/validate.mjs";

const dataFile = new URL("../problems/data/problems.json", import.meta.url);

test("the problem data file is valid", async () => {
  const problems = await readProblems(dataFile);
  assert.ok(problems.length > 0);
});

test("a problem with a mistake is rejected with a clear message", () => {
  const good = {
    problemId: "demo",
    order: 1,
    title: "Demo",
    difficulty: "Easy",
    tags: [],
    description: ["text"],
    examples: [],
    constraints: [],
    functionName: "demo",
    starterCode: "function demo(a) {\n}\n",
    sampleCount: 1,
    tests: [{ args: [1], expected: 1 }],
    approach: ["Think about it."],
    awsNotes: ["Not related to AWS."],
  };
  checkProblem(good);
  assert.throws(() => checkProblem({ ...good, approach: [] }), /approach/);
  assert.throws(() => checkProblem({ ...good, awsNotes: undefined }), /awsNotes/);

  assert.throws(() => checkProblem({ ...good, difficulty: "Impossible" }), /difficulty/);
  assert.throws(() => checkProblem({ ...good, starterCode: "function other() {}" }), /starterCode/);
  assert.throws(() => checkProblem({ ...good, sampleCount: 5 }), /sampleCount/);
  assert.throws(() => checkProblem({ ...good, tests: [{ args: [1] }] }), /expected/);
});
