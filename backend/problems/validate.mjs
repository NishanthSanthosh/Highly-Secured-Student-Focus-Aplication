// Checks for the problems in data/problems.json, used by the seed script and
// the tests so a mistake in the file is caught before it reaches the database.

import { readFile } from "fs/promises";

const DIFFICULTIES = ["Easy", "Medium", "Hard"];

export function checkProblem(problem) {
  const where = `problem "${problem.problemId}"`;
  const need = (ok, message) => {
    if (!ok) {
      throw new Error(`${where}: ${message}`);
    }
  };

  need(
    /^[a-z0-9-]{1,100}$/.test(problem.problemId),
    "problemId must be lowercase letters, numbers and dashes",
  );
  need(Number.isInteger(problem.order), "order must be a whole number");
  need(typeof problem.title === "string" && problem.title !== "", "title is required");
  need(DIFFICULTIES.includes(problem.difficulty), "difficulty must be Easy, Medium or Hard");
  need(Array.isArray(problem.tags), "tags must be a list");
  need(
    Array.isArray(problem.description) && problem.description.length > 0,
    "description must be a list of paragraphs",
  );
  need(Array.isArray(problem.examples), "examples must be a list");
  need(Array.isArray(problem.constraints), "constraints must be a list");
  need(typeof problem.functionName === "string", "functionName is required");
  need(
    typeof problem.starterCode === "string" &&
      problem.starterCode.includes(`function ${problem.functionName}(`),
    "starterCode must define the function named in functionName",
  );
  need(Array.isArray(problem.tests) && problem.tests.length > 0, "tests must be a non-empty list");
  need(
    Number.isInteger(problem.sampleCount) &&
      problem.sampleCount >= 1 &&
      problem.sampleCount <= problem.tests.length,
    "sampleCount must be between 1 and the number of tests",
  );
  // Notes for the AI tutor only; they are never sent to students.
  for (const field of ["approach", "awsNotes"]) {
    need(
      Array.isArray(problem[field]) &&
        problem[field].length > 0 &&
        problem[field].every((line) => typeof line === "string" && line !== ""),
      `${field} must be a non-empty list of text lines`,
    );
  }
  for (const test of problem.tests) {
    need(Array.isArray(test.args), "every test needs an args list");
    need(test.expected !== undefined, "every test needs an expected value");
  }
}

export async function readProblems(path) {
  const problems = JSON.parse(await readFile(path, "utf8"));
  const ids = new Set();
  for (const problem of problems) {
    checkProblem(problem);
    if (ids.has(problem.problemId)) {
      throw new Error(`duplicate problemId "${problem.problemId}"`);
    }
    ids.add(problem.problemId);
  }
  return problems;
}
