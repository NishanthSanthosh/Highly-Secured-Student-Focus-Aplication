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

const TABLE = "student-focus-budget";
const ITEM_ID = /^[A-Za-z0-9_-]{1,64}$/;
const DATE = /^\d{4}-\d{2}-\d{2}$/;
const MAX_NAME = 200;
const MAX_NOTE = 500;

function parseMoney(value, { allowZero = false } = {}) {
  if (value === undefined || value === null || value === "") {
    return { error: "amount required" };
  }
  const amount = Number(value);
  if (Number.isFinite(amount) === false) {
    return { error: "bad amount" };
  }
  if (allowZero) {
    if (amount < 0) {
      return { error: "bad amount" };
    }
  } else if (amount <= 0) {
    return { error: "bad amount" };
  }
  return { amount: Math.round(amount * 100) / 100 };
}

function cleanCategoryFields(body) {
  const fields = {};
  if (body.name !== undefined) {
    const name = text(body.name);
    if (name === "") {
      return { error: "name is required" };
    }
    if (name.length > MAX_NAME) {
      return { error: "name is too long" };
    }
    fields.name = name;
  }
  if (body.budget !== undefined) {
    const { amount, error } = parseMoney(body.budget, { allowZero: true });
    if (error !== undefined) {
      return { error: "bad budget" };
    }
    fields.budget = amount;
  }
  if (body.sort !== undefined) {
    const sort = Number(body.sort);
    if (Number.isFinite(sort) === false || Number.isInteger(sort) === false) {
      return { error: "bad sort" };
    }
    fields.sort = sort;
  }
  return { fields };
}

function cleanExpenseFields(body) {
  const fields = {};
  if (body.categoryId !== undefined) {
    const categoryId = text(body.categoryId);
    if (ITEM_ID.test(categoryId) === false || categoryId.startsWith("cat-") === false) {
      return { error: "bad categoryId" };
    }
    fields.categoryId = categoryId;
  }
  if (body.amount !== undefined) {
    const { amount, error } = parseMoney(body.amount);
    if (error !== undefined) {
      return { error };
    }
    fields.amount = amount;
  }
  if (body.date !== undefined) {
    const date = text(body.date);
    if (DATE.test(date) === false) {
      return { error: "bad date" };
    }
    fields.date = date;
  }
  if (body.note !== undefined) {
    const note = text(body.note);
    if (note.length > MAX_NOTE) {
      return { error: "note is too long" };
    }
    fields.note = note;
  }
  return { fields };
}

async function listBudget(userId) {
  const result = await db.send(
    new QueryCommand({
      TableName: TABLE,
      KeyConditionExpression: "userId = :u",
      ExpressionAttributeValues: marshall({ ":u": userId }),
    }),
  );
  return json(200, (result.Items || []).map((item) => unmarshall(item)));
}

async function createCategory(userId, body) {
  const { fields, error } = cleanCategoryFields(body);
  if (error !== undefined) {
    return json(400, { message: error });
  }
  if (!fields.name) {
    return json(400, { message: "name is required" });
  }

  const itemId = text(body.itemId) || `cat-${Date.now()}`;
  if (ITEM_ID.test(itemId) === false || itemId.startsWith("cat-") === false) {
    return json(400, { message: "bad itemId" });
  }

  const item = {
    userId,
    itemId,
    type: "category",
    name: fields.name,
    budget: fields.budget !== undefined ? fields.budget : 0,
    sort: fields.sort !== undefined ? fields.sort : 0,
  };

  try {
    await db.send(
      new PutItemCommand({
        TableName: TABLE,
        Item: marshall(item),
        ConditionExpression:
          "attribute_not_exists(userId) AND attribute_not_exists(itemId)",
      }),
    );
  } catch (err) {
    if (isConditionFailure(err)) {
      return json(409, { message: "category already exists" });
    }
    throw err;
  }
  return json(201, item);
}

async function createExpense(userId, body) {
  const { fields, error } = cleanExpenseFields(body);
  if (error !== undefined) {
    return json(400, { message: error });
  }
  if (!fields.categoryId) {
    return json(400, { message: "categoryId is required" });
  }
  if (fields.amount === undefined) {
    return json(400, { message: "amount is required" });
  }
  if (!fields.date) {
    return json(400, { message: "date is required" });
  }

  const itemId = text(body.itemId) || `exp-${Date.now()}`;
  if (ITEM_ID.test(itemId) === false || itemId.startsWith("exp-") === false) {
    return json(400, { message: "bad itemId" });
  }

  const item = {
    userId,
    itemId,
    type: "expense",
    categoryId: fields.categoryId,
    amount: fields.amount,
    date: fields.date,
    note: fields.note !== undefined ? fields.note : "",
  };

  try {
    await db.send(
      new PutItemCommand({
        TableName: TABLE,
        Item: marshall(item),
        ConditionExpression:
          "attribute_not_exists(userId) AND attribute_not_exists(itemId)",
      }),
    );
  } catch (err) {
    if (isConditionFailure(err)) {
      return json(409, { message: "expense already exists" });
    }
    throw err;
  }
  return json(201, item);
}

async function updateItem(userId, itemId, fields, label) {
  const keys = Object.keys(fields);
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
    await db.send(
      new UpdateItemCommand({
        TableName: TABLE,
        Key: marshall({ userId, itemId }),
        ConditionExpression:
          "attribute_exists(userId) AND attribute_exists(itemId)",
        UpdateExpression: "SET " + sets.join(", "),
        ExpressionAttributeNames: names,
        ExpressionAttributeValues: marshall(values),
      }),
    );
  } catch (err) {
    if (isConditionFailure(err)) {
      return json(404, { message: `${label} not found` });
    }
    throw err;
  }
  return json(200, { userId, itemId, ...fields });
}

async function deleteItem(userId, itemId) {
  await db.send(
    new DeleteItemCommand({
      TableName: TABLE,
      Key: marshall({ userId, itemId }),
    }),
  );
  return json(200, { deleted: itemId });
}

function pathKind(path) {
  if (path.includes("/categories")) {
    return "categories";
  }
  if (path.includes("/expenses")) {
    return "expenses";
  }
  return "";
}

export const handler = createHandler(async ({ method, userId, body, params, path }) => {
  const itemId = params.itemId || "";
  const kind = pathKind(path);

  if (method === "GET") {
    return listBudget(userId);
  }

  if (method === "POST" && kind === "categories") {
    return createCategory(userId, body);
  }
  if (method === "POST" && kind === "expenses") {
    return createExpense(userId, body);
  }

  if (itemId === "") {
    return json(400, { message: "missing itemId" });
  }
  if (ITEM_ID.test(itemId) === false) {
    return json(400, { message: "bad itemId" });
  }

  if (kind === "categories") {
    if (itemId.startsWith("cat-") === false) {
      return json(400, { message: "bad itemId" });
    }
    if (method === "PATCH") {
      const { fields, error } = cleanCategoryFields(body);
      if (error !== undefined) {
        return json(400, { message: error });
      }
      return updateItem(userId, itemId, fields, "category");
    }
    if (method === "DELETE") {
      return deleteItem(userId, itemId);
    }
  }

  if (kind === "expenses") {
    if (itemId.startsWith("exp-") === false) {
      return json(400, { message: "bad itemId" });
    }
    if (method === "PATCH") {
      const { fields, error } = cleanExpenseFields(body);
      if (error !== undefined) {
        return json(400, { message: error });
      }
      return updateItem(userId, itemId, fields, "expense");
    }
    if (method === "DELETE") {
      return deleteItem(userId, itemId);
    }
  }

  return json(400, { message: "Unsupported method" });
});
