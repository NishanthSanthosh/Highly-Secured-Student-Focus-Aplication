// Runs a student's solution against a problem's test cases in a web worker
// and reports the result the way an online judge would.

const CASE_TIMEOUT_MS = 3000;
const STARTUP_GRACE_MS = 3000;

export function formatValue(value) {
  if (value === undefined) {
    return "undefined";
  }
  return JSON.stringify(value);
}

// Problems marked orderMatters: false accept the answer list in any order.
function canonical(problem, value) {
  if (problem.orderMatters === false && Array.isArray(value)) {
    const sorted = [...value].sort((a, b) => {
      if (typeof a === "number" && typeof b === "number") {
        return a - b;
      }
      return JSON.stringify(a).localeCompare(JSON.stringify(b));
    });
    return JSON.stringify(sorted);
  }
  return JSON.stringify(value);
}

function matches(problem, result, expected) {
  if (result.kind !== "value") {
    return false;
  }
  return canonical(problem, result.value) === canonical(problem, expected);
}

function displayResult(result) {
  if (result.kind === "value") {
    return formatValue(result.value);
  }
  if (result.kind === "undefined") {
    return "undefined (did your function return a value?)";
  }
  return result.text;
}

function emptyCases(tests) {
  return tests.map((test, index) => ({
    index,
    status: "skipped",
    input: test.args,
    expected: test.expected,
    output: "",
    logs: [],
    ms: 0,
    message: "",
  }));
}

function summarize(cases, compileMessage) {
  const total = cases.length;
  let passed = 0;
  let ms = 0;
  let firstProblem = null;
  for (const item of cases) {
    ms += item.ms;
    if (item.status === "passed") {
      passed += 1;
    } else if (item.status !== "skipped" && firstProblem === null) {
      firstProblem = item;
    }
  }

  let status = "Accepted";
  if (compileMessage !== "") {
    status = "Compile Error";
  } else if (firstProblem !== null) {
    const names = {
      failed: "Wrong Answer",
      error: "Runtime Error",
      timeout: "Time Limit Exceeded",
    };
    status = names[firstProblem.status];
  }

  return {
    status,
    message: compileMessage,
    cases,
    passed,
    total,
    ms,
    failedCase: firstProblem,
  };
}

export function runTests({ code, problem, tests, stopOnFail }) {
  return new Promise((resolve) => {
    const cases = emptyCases(tests);
    const worker = new Worker(new URL("./runner.worker.js", import.meta.url), {
      type: "module",
    });

    let current = 0;
    let timer = null;
    let finished = false;

    function finish(compileMessage) {
      if (finished) {
        return;
      }
      finished = true;
      clearTimeout(timer);
      worker.terminate();
      resolve(summarize(cases, compileMessage));
    }

    function watch(limit) {
      clearTimeout(timer);
      timer = setTimeout(() => {
        if (current >= cases.length) {
          finish("");
          return;
        }
        cases[current].status = "timeout";
        cases[current].message = "Your code took too long to finish.";
        finish("");
      }, limit);
    }

    worker.onmessage = (event) => {
      const data = event.data;

      if (data.type === "compile-error") {
        finish(data.message);
        return;
      }
      if (data.type === "done") {
        finish("");
        return;
      }

      const item = cases[data.index];
      item.logs = data.logs;
      item.ms = data.ms;
      if (data.error !== undefined) {
        item.status = "error";
        item.message = data.error;
      } else {
        item.output = displayResult(data.result);
        if (matches(problem, data.result, item.expected)) {
          item.status = "passed";
        } else {
          item.status = "failed";
        }
      }

      if (stopOnFail && item.status !== "passed") {
        finish("");
        return;
      }
      current = data.index + 1;
      if (current < cases.length) {
        watch(CASE_TIMEOUT_MS);
      }
    };

    worker.onerror = (event) => {
      event.preventDefault();
      if (current < cases.length) {
        cases[current].status = "error";
        cases[current].message = event.message || "Runtime error";
      }
      finish("");
    };

    watch(CASE_TIMEOUT_MS + STARTUP_GRACE_MS);
    worker.postMessage({
      code,
      functionName: problem.functionName,
      tests: tests.map((test) => ({ args: test.args })),
    });
  });
}
