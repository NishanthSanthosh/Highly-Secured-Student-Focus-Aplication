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

const TABLE = "student-focus-jobs";
const STATUSES = ["saved", "applied", "interview", "offer", "rejected"];
const JOB_ID = /^[A-Za-z0-9_-]{1,64}$/;
const MAX_LENGTH = { company: 200, role: 200, link: 2000 };
const TEXT_FIELDS = ["company", "role", "link"];

// Returns the cleaned fields that were sent, or a message if one is invalid.
function cleanFields(body) {
  const fields = {};
  for (const key of TEXT_FIELDS) {
    if (body[key] !== undefined) {
      const value = text(body[key]);
      if (value.length > MAX_LENGTH[key]) {
        return { error: `${key} is too long` };
      }
      fields[key] = value;
    }
  }
  if (body.status !== undefined) {
    if (STATUSES.includes(body.status) === false) {
      return { error: "bad status" };
    }
    fields.status = body.status;
  }
  return { fields };
}

async function listJobs(userId) {
  const result = await db.send(
    new QueryCommand({
      TableName: TABLE,
      KeyConditionExpression: "userId = :u",
      ExpressionAttributeValues: marshall({ ":u": userId }),
    }),
  );
  return json(200, (result.Items || []).map((item) => unmarshall(item)));
}

async function createJob(userId, body) {
  const { fields, error } = cleanFields(body);
  if (error !== undefined) {
    return json(400, { message: error });
  }
  if (!fields.company && !fields.role) {
    return json(400, { message: "company or role is required" });
  }

  const jobId = text(body.jobId) || `job-${Date.now()}`;
  if (JOB_ID.test(jobId) === false) {
    return json(400, { message: "bad jobId" });
  }

  const job = {
    userId,
    jobId,
    company: "",
    role: "",
    link: "",
    status: "saved",
    ...fields,
  };

  try {
    await db.send(
      new PutItemCommand({
        TableName: TABLE,
        Item: marshall(job),
        ConditionExpression:
          "attribute_not_exists(userId) AND attribute_not_exists(jobId)",
      }),
    );
  } catch (err) {
    if (isConditionFailure(err)) {
      return json(409, { message: "job already exists" });
    }
    throw err;
  }
  return json(201, job);
}

async function updateJob(userId, jobId, body) {
  const { fields, error } = cleanFields(body);
  if (error !== undefined) {
    return json(400, { message: error });
  }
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
        Key: marshall({ userId, jobId }),
        ConditionExpression:
          "attribute_exists(userId) AND attribute_exists(jobId)",
        UpdateExpression: "SET " + sets.join(", "),
        ExpressionAttributeNames: names,
        ExpressionAttributeValues: marshall(values),
      }),
    );
  } catch (err) {
    if (isConditionFailure(err)) {
      return json(404, { message: "job not found" });
    }
    throw err;
  }
  return json(200, { userId, jobId, ...fields });
}

async function deleteJob(userId, jobId) {
  await db.send(
    new DeleteItemCommand({
      TableName: TABLE,
      Key: marshall({ userId, jobId }),
    }),
  );
  return json(200, { deleted: jobId });
}

export const handler = createHandler(async ({ method, userId, body, params }) => {
  const jobId = params.jobId || "";

  if (method === "GET") {
    return listJobs(userId);
  }
  if (method === "POST") {
    return createJob(userId, body);
  }

  if (jobId === "") {
    return json(400, { message: "missing jobId" });
  }
  if (method === "PATCH") {
    return updateJob(userId, jobId, body);
  }
  if (method === "DELETE") {
    return deleteJob(userId, jobId);
  }

  return json(400, { message: "Unsupported method" });
});
