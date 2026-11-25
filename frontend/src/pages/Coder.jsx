import { Suspense, lazy, useCallback, useEffect, useRef, useState } from "react";
import { Box, Button } from "@chakra-ui/react";
import { useSearchParams } from "react-router-dom";
import { useAuth } from "react-oidc-context";
import { usernameFromUser } from "@/auth/cognito";
import { apiRequest, errorMessage } from "@/api/client";
import {
  hasPendingWrites,
  peekCache,
  putCache,
  writeFinished,
  writeStarted,
} from "@/api/cache";
import { theme } from "@/theme";
import ProblemList from "./coder/ProblemList";
import { loadProgress, saveProgress } from "./coder/progress";

// The editor is only downloaded when a problem is opened.
const Workspace = lazy(() => import("./coder/Workspace"));

// Wait this long after the last keystroke before saving code to the server.
const CODE_SAVE_DELAY_MS = 1500;

// The database calls a problem's key `problemId`; the page uses `id`.
function problemFromApi(problem) {
  return { ...problem, id: problem.problemId };
}

async function apiGetProblems() {
  const list = await apiRequest("/problems", {}, "Could not load the problems");
  return Array.isArray(list) ? list.map(problemFromApi) : [];
}

async function apiGetProblem(problemId) {
  const problem = await apiRequest(
    `/problems/${encodeURIComponent(problemId)}`,
    {},
    "Could not load this problem",
  );
  return problemFromApi(problem);
}

function apiGetProgress() {
  return apiRequest("/coder", {}, "Could not load your progress");
}

function apiSaveProgress(problemId, fields) {
  return apiRequest(
    `/coder/${encodeURIComponent(problemId)}`,
    { method: "PATCH", body: JSON.stringify(fields) },
    "Could not save your progress",
  );
}

// Combines what the server has with what this browser has. The server's code
// wins; anything only this browser has is sent up so it is not lost.
function mergeProgress(local, serverItems, knownIds) {
  const merged = { solved: { ...local.solved }, code: { ...local.code } };
  const serverIds = new Set();
  for (const item of serverItems) {
    serverIds.add(item.problemId);
    if (typeof item.code === "string") {
      merged.code[item.problemId] = item.code;
    }
    if (item.solved === true) {
      merged.solved[item.problemId] = true;
    }
  }

  const uploads = [];
  const problemIds = new Set([
    ...Object.keys(local.code),
    ...Object.keys(local.solved),
  ]);
  for (const problemId of problemIds) {
    if (knownIds.has(problemId) === false) {
      continue;
    }
    const server = serverItems.find((item) => item.problemId === problemId);
    const fields = {};
    if (serverIds.has(problemId) === false) {
      if (local.code[problemId] !== undefined) {
        fields.code = local.code[problemId];
      }
    }
    if (local.solved[problemId] === true) {
      if (server === undefined || server.solved !== true) {
        fields.solved = true;
      }
    }
    if (Object.keys(fields).length > 0) {
      uploads.push([problemId, fields]);
    }
  }
  return { merged, uploads };
}

function Message({ children }) {
  return (
    <Box color={theme.muted} fontSize="14px">
      {children}
    </Box>
  );
}

export default function Coder() {
  const auth = useAuth();
  const username = usernameFromUser(auth.user);
  const [searchParams, setSearchParams] = useSearchParams();
  const listKey = `problems:${username}`;
  // Problems seen on an earlier visit show straight away while fresh ones load.
  const cachedList = peekCache(listKey);
  const [problems, setProblems] = useState(() =>
    cachedList === undefined ? [] : cachedList,
  );
  const [progress, setProgress] = useState(() => loadProgress(username));
  const [ready, setReady] = useState(cachedList !== undefined);
  const [attempt, setAttempt] = useState(0);
  const [problemsError, setProblemsError] = useState("");
  const [errorText, setErrorText] = useState("");
  const [openProblem, setOpenProblem] = useState(null);
  const [openError, setOpenError] = useState(null);
  const codeTimers = useRef(new Map());

  const problemId = searchParams.get("problem") || "";
  const detailKey = `problem:${username}:${problemId}`;

  // The list of problems and the student's progress.
  useEffect(() => {
    let cancelled = false;

    async function load() {
      const local = loadProgress(username);

      // Ask for both at once instead of one after the other.
      const listRequest = apiGetProblems();
      const progressRequest = apiGetProgress();
      // Avoid an "unhandled rejection" warning if we return early below.
      progressRequest.catch(() => {});

      let list;
      try {
        list = await listRequest;
        putCache(listKey, list);
      } catch (err) {
        if (cancelled === false) {
          setProblemsError(errorMessage(err, "Could not load the problems"));
          setReady(true);
        }
        return;
      }

      let items;
      try {
        items = await progressRequest;
      } catch (err) {
        if (cancelled === false) {
          // Keep working from this browser's copy.
          setProblems(list);
          setProblemsError("");
          setProgress(local);
          setReady(true);
          setErrorText(errorMessage(err, "Could not load your progress"));
        }
        return;
      }
      if (cancelled) {
        return;
      }

      // Code typed a moment ago may still be on its way to the server, so
      // the server's copy could be older. Keep this browser's copy then.
      if (hasPendingWrites()) {
        setProblems(list);
        setProblemsError("");
        setReady(true);
        return;
      }

      const { merged, uploads } = mergeProgress(
        local,
        Array.isArray(items) ? items : [],
        new Set(list.map((problem) => problem.id)),
      );
      setProblems(list);
      setProblemsError("");
      setProgress(merged);
      saveProgress(username, merged);
      setReady(true);

      try {
        for (const [id, fields] of uploads) {
          await apiSaveProgress(id, fields);
        }
      } catch (err) {
        setErrorText(errorMessage(err, "Could not save your progress"));
      }
    }

    load();
    return () => {
      cancelled = true;
    };
  }, [username, attempt, listKey]);

  // The full problem (description, examples, tests) for the one being opened.
  useEffect(() => {
    if (problemId === "") {
      return;
    }
    let cancelled = false;
    apiGetProblem(problemId)
      .then((problem) => {
        putCache(detailKey, problem);
        if (cancelled === false) {
          setOpenProblem(problem);
        }
      })
      .catch((err) => {
        if (cancelled === false) {
          setOpenError({
            id: problemId,
            message: errorMessage(err, "Could not load this problem"),
          });
        }
      });
    return () => {
      cancelled = true;
    };
  }, [problemId, detailKey]);

  const updateProgress = useCallback(
    (change) => {
      setProgress((current) => {
        const next = change(current);
        saveProgress(username, next);
        return next;
      });
    },
    [username],
  );

  const saveToServer = useCallback((id, fields) => {
    writeStarted();
    return apiSaveProgress(id, fields)
      .then(() => setErrorText(""))
      .catch((err) =>
        setErrorText(errorMessage(err, "Could not save your progress")),
      )
      .finally(writeFinished);
  }, []);

  const saveCode = useCallback(
    (id, code) => {
      updateProgress((current) => {
        if (current.code[id] === code) {
          return current;
        }
        return { ...current, code: { ...current.code, [id]: code } };
      });

      // Typing triggers many changes, so the server only gets the last one.
      // The timer is left running if the student leaves the page.
      // Until it fires, the save counts as pending so a fetch cannot
      // replace the code on screen with an older server copy.
      const timers = codeTimers.current;
      if (timers.has(id)) {
        clearTimeout(timers.get(id));
      } else {
        writeStarted();
      }
      timers.set(
        id,
        setTimeout(() => {
          timers.delete(id);
          saveToServer(id, { code }).finally(writeFinished);
        }, CODE_SAVE_DELAY_MS),
      );
    },
    [updateProgress, saveToServer],
  );

  const markSolved = useCallback(
    (id) => {
      updateProgress((current) => ({
        ...current,
        solved: { ...current.solved, [id]: true },
      }));
      saveToServer(id, { solved: true });
    },
    [updateProgress, saveToServer],
  );

  if (ready === false) {
    return <Message>Loading...</Message>;
  }

  if (problemsError !== "") {
    return (
      <Box>
        <Box color="#b42318" fontSize="sm" marginBottom="0.75rem">
          {problemsError}
        </Box>
        <Button
          variant="plain"
          padding="0.4rem 0.9rem"
          borderRadius="999px"
          background={theme.brand}
          color="white"
          fontSize="13px"
          fontWeight="700"
          onClick={() => {
            setReady(false);
            setProblemsError("");
            setAttempt((count) => count + 1);
          }}
        >
          Try again
        </Button>
      </Box>
    );
  }

  const notice =
    errorText === "" ? null : (
      <Box color="#b42318" fontSize="sm" marginBottom="0.75rem">
        {errorText}
      </Box>
    );

  if (problemId === "") {
    return (
      <Box>
        {notice}
        <ProblemList
          problems={problems}
          solved={progress.solved}
          onOpen={(id) => setSearchParams({ problem: id })}
        />
      </Box>
    );
  }

  // The problem fetched now, or the copy kept from an earlier visit.
  const shownProblem =
    openProblem !== null && openProblem.id === problemId
      ? openProblem
      : peekCache(detailKey);

  if (shownProblem !== undefined && shownProblem !== null) {
    return (
      <Box>
        {notice}
        <Suspense fallback={<Message>Loading editor...</Message>}>
          <Workspace
            key={shownProblem.id}
            problem={shownProblem}
            savedCode={progress.code[shownProblem.id]}
            onCodeChange={saveCode}
            onSolved={markSolved}
            onBack={() => setSearchParams({})}
          />
        </Suspense>
      </Box>
    );
  }

  if (openError !== null && openError.id === problemId) {
    return (
      <Box>
        <Box color="#b42318" fontSize="sm" marginBottom="0.75rem">
          {openError.message}
        </Box>
        <Button
          variant="plain"
          padding="0"
          color={theme.brand}
          fontSize="13px"
          fontWeight="700"
          onClick={() => setSearchParams({})}
        >
          Back to all problems
        </Button>
      </Box>
    );
  }

  return <Message>Loading problem...</Message>;
}
