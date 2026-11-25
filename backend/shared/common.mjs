// Code shared by the habits, jobs and coder Lambdas: Cognito token checking,
// request parsing and JSON responses.

import { DynamoDBClient } from "@aws-sdk/client-dynamodb";

export const db = new DynamoDBClient({});

// Settings come from the Lambda's environment variables (set by deploy.ps1).
// Without them the function refuses to start, so a misconfigured deployment
// can never accept tokens it should not.
export function requiredEnv(name) {
  const value = process.env[name];
  if (!value) {
    throw new Error(`Missing environment variable ${name}`);
  }
  return value;
}

const COGNITO_ISSUER = requiredEnv("COGNITO_ISSUER");
const COGNITO_CLIENT_ID = requiredEnv("COGNITO_CLIENT_ID");
const ALLOWED_ORIGIN = requiredEnv("ALLOWED_ORIGIN");

const headers = {
  "Content-Type": "application/json",
  "Access-Control-Allow-Origin": ALLOWED_ORIGIN,
  "Access-Control-Allow-Headers": "Content-Type,Authorization",
  "Access-Control-Allow-Methods": "GET,POST,PATCH,DELETE,OPTIONS",
};

export function json(statusCode, body) {
  return { statusCode, headers, body: JSON.stringify(body) };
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

// ---------- signed-in user ----------

// API Gateway's JWT authorizer has already checked the token's signature,
// expiry, issuer and app (audience) before this code runs, so the checks are
// not repeated here (that cost an extra network call on every cold start).
// What the authorizer does not check is the kind of token, so that is done
// here, and a request that arrives without the authorizer's claims is refused.
function signedInUser(event) {
  const jwt = event.requestContext && event.requestContext.authorizer
    ? event.requestContext.authorizer.jwt
    : undefined;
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
// ---------- request parsing ----------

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

// Wraps a service so it only has to deal with already-checked requests:
//   handle({ method, userId, body, params }) -> response
export function createHandler(handle) {
  return async (event) => {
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
      });
    } catch (err) {
      console.error(err);
      return json(500, { message: "server error" });
    }
  };
}
