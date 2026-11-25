import { QueryCommand, UpdateItemCommand } from "@aws-sdk/client-dynamodb";
import { marshall, unmarshall } from "@aws-sdk/util-dynamodb";
import { createHandler, db, json } from "../shared/common.mjs";

const TABLE = "student-focus-coder";
const PROBLEM_ID = /^[a-z0-9-]{1,100}$/;
const MAX_CODE_LENGTH = 50000;

async function listProgress(userId) {
  const result = await db.send(
    new QueryCommand({
      TableName: TABLE,
      KeyConditionExpression: "userId = :u",
      ExpressionAttributeValues: marshall({ ":u": userId }),
    }),
  );
  const items = (result.Items || []).map((item) => {
    const { problemId, code, solved } = unmarshall(item);
    return { problemId, code, solved: solved === true };
  });
  return json(200, items);
}

// PATCH /coder/{problemId}  body: { code?: string, solved?: boolean }
// Creates the record the first time a problem is saved.
async function saveProgress(userId, problemId, body) {
  if (PROBLEM_ID.test(problemId) === false) {
    return json(400, { message: "bad problemId" });
  }

  const names = { "#updatedAt": "updatedAt" };
  const values = { ":updatedAt": new Date().toISOString() };
  const sets = ["#updatedAt = :updatedAt"];

  if (body.code !== undefined) {
    if (typeof body.code !== "string") {
      return json(400, { message: "code must be text" });
    }
    if (body.code.length > MAX_CODE_LENGTH) {
      return json(400, { message: "code is too long" });
    }
    names["#code"] = "code";
    values[":code"] = body.code;
    sets.push("#code = :code");
  }

  if (body.solved !== undefined) {
    if (typeof body.solved !== "boolean") {
      return json(400, { message: "solved must be true or false" });
    }
    names["#solved"] = "solved";
    values[":solved"] = body.solved;
    sets.push("#solved = :solved");
  }

  if (sets.length === 1) {
    return json(400, { message: "no fields" });
  }

  await db.send(
    new UpdateItemCommand({
      TableName: TABLE,
      Key: marshall({ userId, problemId }),
      UpdateExpression: "SET " + sets.join(", "),
      ExpressionAttributeNames: names,
      ExpressionAttributeValues: marshall(values),
    }),
  );
  return json(200, { problemId, saved: true });
}

export const handler = createHandler(async ({ method, userId, body, params }) => {
  if (method === "GET") {
    return listProgress(userId);
  }
  if (method === "PATCH") {
    if (!params.problemId) {
      return json(400, { message: "missing problemId" });
    }
    return saveProgress(userId, params.problemId, body);
  }
  return json(400, { message: "Unsupported method" });
});
