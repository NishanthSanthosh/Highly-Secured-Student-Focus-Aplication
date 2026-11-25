import test from "node:test";
import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";

const common = new URL("../shared/common.mjs", import.meta.url).href;

function load(env) {
  return spawnSync(
    process.execPath,
    ["--input-type=module", "-e", `await import(${JSON.stringify(common)})`],
    { env: { PATH: process.env.PATH, ...env }, encoding: "utf8" },
  );
}

test("a Lambda without its settings refuses to start", () => {
  const result = load({});
  assert.notEqual(result.status, 0);
  assert.match(result.stderr, /Missing environment variable COGNITO_ISSUER/);
});

test("a Lambda with all its settings starts", () => {
  const result = load({
    COGNITO_ISSUER: "https://example.com/pool",
    COGNITO_CLIENT_ID: "client",
    ALLOWED_ORIGIN: "http://localhost:5173",
  });
  assert.equal(result.status, 0, result.stderr);
});
