// Runs the student's code away from the page. A web worker has no access to
// the DOM, cookies, local storage or the signed-in user's token. Network
// access is switched off below as well.

const blocked = [
  "fetch",
  "XMLHttpRequest",
  "WebSocket",
  "EventSource",
  "importScripts",
  "indexedDB",
  "caches",
];
for (const name of blocked) {
  try {
    Object.defineProperty(self, name, { value: undefined, writable: false });
  } catch {
    // Some browsers do not allow overriding every name. That is fine.
  }
}

const MAX_LOG_LINES = 50;
const MAX_LOG_CHARS = 2000;

function formatLogValue(value) {
  if (typeof value === "string") {
    return value;
  }
  try {
    const text = JSON.stringify(value);
    if (text === undefined) {
      return String(value);
    }
    return text;
  } catch {
    return String(value);
  }
}

function plainResult(value) {
  if (value === undefined) {
    return { kind: "undefined" };
  }
  try {
    return { kind: "value", value: JSON.parse(JSON.stringify(value)) };
  } catch {
    return { kind: "unserializable", text: String(value) };
  }
}

function loadFunction(code, functionName) {
  const body = `${code}\n;return typeof ${functionName} === "function" ? ${functionName} : undefined;`;
  return new Function(body)();
}

self.onmessage = (event) => {
  const { code, functionName, tests } = event.data;

  let logs = [];
  console.log = (...parts) => {
    if (logs.length < MAX_LOG_LINES) {
      logs.push(parts.map(formatLogValue).join(" ").slice(0, MAX_LOG_CHARS));
    }
  };

  let fn;
  try {
    fn = loadFunction(code, functionName);
  } catch (err) {
    self.postMessage({ type: "compile-error", message: String(err.message) });
    return;
  }
  if (fn === undefined) {
    self.postMessage({
      type: "compile-error",
      message: `Function "${functionName}" is not defined.`,
    });
    return;
  }

  for (let index = 0; index < tests.length; index += 1) {
    logs = [];
    const args = structuredClone(tests[index].args);
    const started = performance.now();
    try {
      const returned = fn(...args);
      const ms = performance.now() - started;
      self.postMessage({
        type: "case",
        index,
        result: plainResult(returned),
        logs,
        ms,
      });
    } catch (err) {
      self.postMessage({
        type: "case",
        index,
        error: String(err && err.message ? err.message : err),
        logs,
        ms: performance.now() - started,
      });
    }
  }

  self.postMessage({ type: "done" });
};
