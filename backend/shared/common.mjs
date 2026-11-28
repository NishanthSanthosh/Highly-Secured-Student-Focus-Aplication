

import { DynamoDBClient } from "@aws-sdk/client-dynamodb";

export const db = new DynamoDBClient({});

export function requiredEnv(name) {
  const value = process.env[name];
  if (!value) {
    throw new Error(`Missing environment variable ${name}`);
  }
  return value;
}

const COGNITO_ISSUER = requiredEnv("COGNITO_ISSUER");
const COGNITO_CLIENT_ID = requiredEnv("COGNITO_CLIENT_ID");
const ALLOWED_ORIGINS = requiredEnv("ALLOWED_ORIGIN")
  .split(",")
  .map((value) => value.trim())
  .filter((value) => value !== "");

let requestOrigin = ALLOWED_ORIGINS[0];

function pickOrigin(event) {
  const headersIn = event && event.headers ? event.headers : {};
  const origin = headersIn.origin || headersIn.Origin || "";
  if (ALLOWED_ORIGINS.includes(origin)) {
    return origin;
  }
  return ALLOWED_ORIGINS[0];
}

function responseHeaders() {
  return {
    "Content-Type": "application/json",
    "Access-Control-Allow-Origin": requestOrigin,
    "Access-Control-Allow-Headers": "Content-Type,Authorization",
    "Access-Control-Allow-Methods": "GET,POST,PATCH,DELETE,OPTIONS"
  };
}

export function json(statusCode, body) {
  return { statusCode, headers: responseHeaders(), body: JSON.stringify(body) };
}

export function text(value) {
  if (value === undefined || value === null) {
    return "";
  }
  return String(value).trim();
}

export function isConditionFailure(err) {
  return err.name === "ConditionalCheckFailedException";
}

function signedInUser(event) {
  const jwt = event.requestContext && event.requestContext.authorizer ?
  event.requestContext.authorizer.jwt :
  undefined;
  const claims = jwt && jwt.claims ? jwt.claims : undefined;
  if (claims === undefined) {
    return { error: "missing token" };
  }
  if (claims.token_use !== "access") {
    return { error: "bad token use" };
  }
  if (claims.iss !== COGNITO_ISSUER) {
    return { error: "bad issuer" };
  }
  if ((claims.client_id || claims.aud) !== COGNITO_CLIENT_ID) {
    return { error: "bad audience" };
  }
  if (!claims.sub) {
    return { error: "bad token" };
  }
  return { userId: String(claims.sub) };
}

function requestMethod(event) {
  if (event.requestContext && event.requestContext.http) {
    if (event.requestContext.http.method) {
      return event.requestContext.http.method;
    }
  }
  return event.action || "GET";
}

function requestBody(event) {
  if (!event.body) {
    return {};
  }
  const body = JSON.parse(event.body);
  if (body === null || typeof body !== "object" || Array.isArray(body)) {
    throw new Error("body must be an object");
  }
  return body;
}

function requestPath(event) {
  if (event.rawPath) {
    return String(event.rawPath);
  }
  if (event.requestContext && event.requestContext.http) {
    if (event.requestContext.http.path) {
      return String(event.requestContext.http.path);
    }
  }
  return "";
}

export function createHandler(handle) {
  return async (event) => {
    requestOrigin = pickOrigin(event);
    const method = requestMethod(event);
    if (method === "OPTIONS") {
      return json(200, {});
    }

    const user = signedInUser(event);
    if (user.error !== undefined) {
      return json(401, { message: user.error });
    }

    let body;
    try {
      body = requestBody(event);
    } catch {
      return json(400, { message: "bad json" });
    }

    try {
      return await handle({
        method,
        userId: user.userId,
        body,
        params: event.pathParameters || {},
        path: requestPath(event)
      });
    } catch (err) {
      console.error(err);
      return json(500, { message: "server error" });
    }
  };
}
