import {
  PutItemCommand,
  QueryCommand,
  UpdateItemCommand,
  DeleteItemCommand,
} from "@aws-sdk/client-dynamodb";
import { marshall, unmarshall } from "@aws-sdk/util-dynamodb";
import {
  createHandler,
  db,
  isConditionFailure,
  json,
  text,
} from "../shared/common.mjs";

const TABLE = "student-focus-habits";
const HABIT_FIELDS = ["name", "cue", "twoMinute", "identity"];
const DATE_KEY = /^\d{4}-\d{2}-\d{2}$/;

function cleanChecks(value) {
  const checks = {};
  if (value && typeof value === "object") {
    for (const [key, done] of Object.entries(value)) {
      if (done === true && DATE_KEY.test(key)) {
        checks[key] = true;
      }
    }
  }
  return checks;
}

async function listHabits(userId) {
  const result = await db.send(
    new QueryCommand({
      TableName: TABLE,
      KeyConditionExpression: "userId = :u",
      ExpressionAttributeValues: marshall({ ":u": userId }),
    }),
  );
  return json(200, (result.Items || []).map((item) => unmarshall(item)));
}

async function createHabit(userId, body) {
  const name = text(body.name);
  if (name === "") {
    return json(400, { message: "missing name" });
  }

  const habit = {
    userId,
    habitId: text(body.habitId) || String(Date.now()),
    name,
    cue: text(body.cue),
    twoMinute: text(body.twoMinute),
    identity: text(body.identity),
    checks: cleanChecks(body.checks),
  };

  try {
    await db.send(
      new PutItemCommand({
        TableName: TABLE,
        Item: marshall(habit),
        ConditionExpression:
          "attribute_not_exists(userId) AND attribute_not_exists(habitId)",
      }),
    );
  } catch (err) {
    if (isConditionFailure(err)) {
      return json(409, { message: "habit already exists" });
    }
    throw err;
  }
  return json(201, habit);
}

async function updateHabit(userId, habitId, body) {
  const fields = {};
  for (const key of HABIT_FIELDS) {
    if (body[key] !== undefined) {
      fields[key] = text(body[key]);
    }
  }
  const keys = Object.keys(fields);
  if (keys.length === 0) {
    return json(400, { message: "no fields" });
  }
  if (fields.name === "") {
    return json(400, { message: "missing name" });
  }

  const names = {};
  const values = {};
  const sets = keys.map((key) => {
    names[`#${key}`] = key;
    values[`:${key}`] = fields[key];
    return `#${key} = :${key}`;
  });

  try {
    await db.send(
      new UpdateItemCommand({
        TableName: TABLE,
        Key: marshall({ userId, habitId }),
        ConditionExpression:
          "attribute_exists(userId) AND attribute_exists(habitId)",
        UpdateExpression: "SET " + sets.join(", "),
        ExpressionAttributeNames: names,
        ExpressionAttributeValues: marshall(values),
      }),
    );
  } catch (err) {
    if (isConditionFailure(err)) {
      return json(404, { message: "habit not found" });
    }
    throw err;
  }
  return json(200, { userId, habitId, ...fields });
}

async function deleteHabit(userId, habitId) {
  await db.send(
    new DeleteItemCommand({
      TableName: TABLE,
      Key: marshall({ userId, habitId }),
    }),
  );
  return json(200, { deleted: habitId });
}

// PATCH /habits/{habitId}/checks/{date}  body: { "done": true | false }
async function setCheck(userId, habitId, date, body) {
  if (DATE_KEY.test(date) === false) {
    return json(400, { message: "bad date" });
  }
  if (typeof body.done !== "boolean") {
    return json(400, { message: "done must be true or false" });
  }

  const command = {
    TableName: TABLE,
    Key: marshall({ userId, habitId }),
    ConditionExpression:
      "attribute_exists(userId) AND attribute_exists(habitId)",
    ExpressionAttributeNames: { "#checks": "checks", "#day": date },
  };
  if (body.done) {
    command.UpdateExpression = "SET #checks.#day = :yes";
    command.ExpressionAttributeValues = marshall({ ":yes": true });
  } else {
    command.UpdateExpression = "REMOVE #checks.#day";
  }

  try {
    await db.send(new UpdateItemCommand(command));
  } catch (err) {
    if (isConditionFailure(err)) {
      return json(404, { message: "habit not found" });
    }
    throw err;
  }
  return json(200, { habitId, date, done: body.done });
}

export const handler = createHandler(async ({ method, userId, body, params }) => {
  const habitId = params.habitId || "";
  const date = params.date || "";

  if (method === "GET") {
    return listHabits(userId);
  }
  if (method === "POST") {
    return createHabit(userId, body);
  }

  if (habitId === "") {
    return json(400, { message: "missing habitId" });
  }
  if (method === "PATCH" && date !== "") {
    return setCheck(userId, habitId, date, body);
  }
  if (method === "PATCH") {
    return updateHabit(userId, habitId, body);
  }
  if (method === "DELETE") {
    return deleteHabit(userId, habitId);
  }

  return json(400, { message: "Unsupported method" });
});
