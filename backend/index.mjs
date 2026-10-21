import crypto from "crypto";
import {
  DynamoDBClient,
  PutItemCommand,
  QueryCommand,
  UpdateItemCommand,
  DeleteItemCommand,
} from "@aws-sdk/client-dynamodb";
import { marshall, unmarshall } from "@aws-sdk/util-dynamodb";

const client = new DynamoDBClient({});
const TABLE = "student-focus-tasks";
const headers = {
  "Content-Type": "application/json",
  "Access-Control-Allow-Origin": "http://localhost:5173",
  "Access-Control-Allow-Headers": "Content-Type,Authorization",
  "Access-Control-Allow-Methods": "GET,POST,PATCH,DELETE,OPTIONS",
};

const TASK_FIELDS = [
  "title",
  "status",
  "sprint",
  "priority",
  "dueDate",
  "weekStart",
  "minutes",
  "pomodoros",
];

function json(statusCode, body) {
  return { statusCode, headers, body: JSON.stringify(body) };
}

function toPem(raw) {
  const body = String(raw)
    .replace("-----BEGIN PUBLIC KEY-----", "")
    .replace("-----END PUBLIC KEY-----", "")
    .replace(/\s/g, "");
  const lines = body.match(/.{1,64}/g).join("\n");
  return "-----BEGIN PUBLIC KEY-----\n" + lines + "\n-----END PUBLIC KEY-----";
}

function textOrBlank(value) {
  if (value === undefined) {
    return "";
  }
  if (value === null) {
    return "";
  }
  return value;
}

function numberOr(value, fallback) {
  if (value === undefined) {
    return fallback;
  }
  if (value === null) {
    return fallback;
  }
  return value;
}

function getToken(event) {
  let header = "";
  if (event.headers !== undefined) {
    if (event.headers.authorization !== undefined) {
      header = event.headers.authorization;
    }
    if (header === "") {
      if (event.headers.Authorization !== undefined) {
        header = event.headers.Authorization;
      }
    }
  }
  const match = String(header).match(/^Bearer\s+(.+)$/i);
  if (match === null) {
    return "";
  }
  return match[1];
}

function decodePart(part) {
  const padded =
    part.replace(/-/g, "+").replace(/_/g, "/") +
    "===".slice((part.length + 3) % 4);
  return Buffer.from(padded, "base64");
}

function verifyJwt(token) {
  const issuer = process.env.KEYCLOAK_ISSUER;
  const pem = toPem(process.env.KEYCLOAK_PUBLIC_KEY);
  const [h, p, s] = token.split(".");
  if (h === undefined) {
    throw new Error("bad token");
  }
  if (p === undefined) {
    throw new Error("bad token");
  }
  if (s === undefined) {
    throw new Error("bad token");
  }
  if (h === "") {
    throw new Error("bad token");
  }
  if (p === "") {
    throw new Error("bad token");
  }
  if (s === "") {
    throw new Error("bad token");
  }

  const ok = crypto.verify(
    "RSA-SHA256",
    Buffer.from(`${h}.${p}`),
    pem,
    decodePart(s),
  );
  if (ok === false) {
    throw new Error("bad signature");
  }

  const payload = JSON.parse(decodePart(p).toString());
  if (payload.iss !== issuer) {
    throw new Error("bad issuer");
  }
  const now = Math.floor(Date.now() / 1000);
  if (payload.exp !== undefined) {
    if (payload.exp < now) {
      throw new Error("expired");
    }
  }
  return payload;
}

function pickTaskFields(body) {
  const out = {};
  for (const key of TASK_FIELDS) {
    if (body[key] !== undefined) {
      out[key] = body[key];
    }
  }
  return out;
}

function requestMethod(event) {
  if (event.requestContext !== undefined) {
    if (event.requestContext.http !== undefined) {
      if (event.requestContext.http.method !== undefined) {
        return event.requestContext.http.method;
      }
    }
  }
  if (event.action !== undefined) {
    if (event.action !== "") {
      return event.action;
    }
  }
  return "GET";
}

function requestTaskId(event) {
  if (event.pathParameters === undefined) {
    return undefined;
  }
  if (event.pathParameters === null) {
    return undefined;
  }
  return event.pathParameters.taskId;
}

function requestBody(event) {
  if (event.body === undefined) {
    return {};
  }
  if (event.body === null) {
    return {};
  }
  if (event.body === "") {
    return {};
  }
  return JSON.parse(event.body);
}

export const handler = async (event) => {
  const method = requestMethod(event);

  if (method === "OPTIONS") {
    return json(200, {});
  }

  const token = getToken(event);
  if (token === "") {
    return json(401, { message: "missing token" });
  }

  let payload;
  try {
    payload = verifyJwt(token);
  } catch (err) {
    return json(401, { message: err.message });
  }

  const userId = payload.sub;
  const taskId = requestTaskId(event);
  const body = requestBody(event);

  if (method === "GET") {
    const result = await client.send(
      new QueryCommand({
        TableName: TABLE,
        KeyConditionExpression: "userId = :u",
        ExpressionAttributeValues: marshall({ ":u": userId }),
      }),
    );
    let savedItems = result.Items;
    if (savedItems === undefined) {
      savedItems = [];
    }
    const items = [];
    for (const item of savedItems) {
      items.push(unmarshall(item));
    }
    return json(200, items);
  }

  if (method === "POST") {
    const title = String(textOrBlank(body.title)).trim();
    if (title === "") {
      return json(400, { message: "missing title" });
    }

    let createdId = body.taskId;
    if (createdId === undefined) {
      createdId = Date.now();
    }
    if (createdId === null) {
      createdId = Date.now();
    }
    if (createdId === "") {
      createdId = Date.now();
    }

    let status = body.status;
    if (status === undefined) {
      status = "todo";
    }
    if (status === "") {
      status = "todo";
    }

    let sprint = body.sprint;
    if (sprint === undefined) {
      sprint = "backlog";
    }
    if (sprint === "") {
      sprint = "backlog";
    }

    let priority = body.priority;
    if (priority === undefined) {
      priority = "medium";
    }
    if (priority === "") {
      priority = "medium";
    }

    const item = {
      userId,
      taskId: String(createdId),
      title,
      status,
      sprint,
      priority,
      dueDate: textOrBlank(body.dueDate),
      weekStart: textOrBlank(body.weekStart),
      minutes: numberOr(body.minutes, 25),
      pomodoros: numberOr(body.pomodoros, 0),
    };
    try {
      await client.send(
        new PutItemCommand({
          TableName: TABLE,
          Item: marshall(item),
          ConditionExpression:
            "attribute_not_exists(userId) AND attribute_not_exists(taskId)",
        }),
      );
    } catch (err) {
      if (err.name !== "ConditionalCheckFailedException") {
        throw err;
      }
    }
    return json(201, item);
  }

  if (method === "PATCH") {
    const fields = pickTaskFields(body);
    const keys = Object.keys(fields);
    if (taskId === undefined) {
      return json(400, { message: "missing taskId" });
    }
    if (taskId === "") {
      return json(400, { message: "missing taskId" });
    }
    if (keys.length === 0) {
      return json(400, { message: "no fields" });
    }

    const names = {};
    const values = {};
    const sets = keys.map((key) => {
      names[`#${key}`] = key;
      values[`:${key}`] = fields[key];
      return `#${key} = :${key}`;
    });

    try {
      await client.send(
        new UpdateItemCommand({
          TableName: TABLE,
          Key: marshall({ userId, taskId }),
          ConditionExpression:
            "attribute_exists(userId) AND attribute_exists(taskId)",
          UpdateExpression: "SET " + sets.join(", "),
          ExpressionAttributeNames: names,
          ExpressionAttributeValues: marshall(values),
        }),
      );
    } catch (err) {
      if (err.name !== "ConditionalCheckFailedException") {
        throw err;
      }
      let title = fields.title;
      if (title === undefined) {
        title = "Untitled";
      }
      if (title === "") {
        title = "Untitled";
      }
      let status = fields.status;
      if (status === undefined) {
        status = "todo";
      }
      if (status === "") {
        status = "todo";
      }
      let sprint = fields.sprint;
      if (sprint === undefined) {
        sprint = "backlog";
      }
      if (sprint === "") {
        sprint = "backlog";
      }
      let priority = fields.priority;
      if (priority === undefined) {
        priority = "medium";
      }
      if (priority === "") {
        priority = "medium";
      }
      await client.send(
        new PutItemCommand({
          TableName: TABLE,
          Item: marshall({
            userId,
            taskId,
            title,
            status,
            sprint,
            priority,
            dueDate: textOrBlank(fields.dueDate),
            weekStart: textOrBlank(fields.weekStart),
            minutes: numberOr(fields.minutes, 25),
            pomodoros: numberOr(fields.pomodoros, 0),
          }),
        }),
      );
    }
    return json(200, { userId, taskId, ...fields });
  }

  if (method === "DELETE") {
    if (taskId === undefined) {
      return json(400, { message: "missing taskId" });
    }
    if (taskId === "") {
      return json(400, { message: "missing taskId" });
    }
    await client.send(
      new DeleteItemCommand({
        TableName: TABLE,
        Key: marshall({ userId, taskId }),
      }),
    );
    return json(200, { deleted: taskId });
  }

  return json(400, { message: "Unsupported method" });
};
