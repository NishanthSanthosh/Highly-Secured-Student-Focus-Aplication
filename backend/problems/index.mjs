// Read-only API for the practice problems shown on the Editor page.
//   GET /problems              -> short list (title, difficulty, tags)
//   GET /problems/{problemId}  -> the whole problem, including its test cases
// Problems are loaded into the table by backend/problems/seed.mjs.

import { GetItemCommand, ScanCommand } from "@aws-sdk/client-dynamodb";
import { marshall, unmarshall } from "@aws-sdk/util-dynamodb";
import { createHandler, db, json } from "../shared/common.mjs";

const TABLE = "student-focus-problems";
const PROBLEM_ID = /^[a-z0-9-]{1,100}$/;

async function listProblems() {
  const summaries = [];
  let startKey;
  do {
    const result = await db.send(
      new ScanCommand({
        TableName: TABLE,
        ProjectionExpression: "problemId, #order, title, difficulty, tags",
        ExpressionAttributeNames: { "#order": "order" },
        ExclusiveStartKey: startKey,
      }),
    );
    for (const item of result.Items || []) {
      summaries.push(unmarshall(item));
    }
    startKey = result.LastEvaluatedKey;
  } while (startKey !== undefined);

  summaries.sort((a, b) => a.order - b.order);
  return json(200, summaries);
}

async function getProblem(problemId) {
  if (PROBLEM_ID.test(problemId) === false) {
    return json(400, { message: "bad problemId" });
  }
  const result = await db.send(
    new GetItemCommand({ TableName: TABLE, Key: marshall({ problemId }) }),
  );
  if (result.Item === undefined) {
    return json(404, { message: "problem not found" });
  }
  const problem = unmarshall(result.Item);
  // Notes written for the AI tutor (they outline the solution), not students.
  delete problem.approach;
  delete problem.awsNotes;
  return json(200, problem);
}

export const handler = createHandler(async ({ method, params }) => {
  if (method !== "GET") {
    return json(400, { message: "Unsupported method" });
  }
  if (params.problemId) {
    return getProblem(params.problemId);
  }
  return listProblems();
});
