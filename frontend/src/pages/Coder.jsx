import { useEffect, useState } from "react";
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
import Workspace from "./coder/Workspace";
import { loadProgress, saveProgress } from "./coder/progress";

const CODE_SAVE_DELAY_MS = 1500;
const codeTimers = {};

function problemFromApi(problem) {
  return Object.assign({}, problem, { id: problem.problemId });
}

async function apiGetProblems() {
  const list = await apiRequest("/problems", {}, "Could not load the problems");
  return Array.isArray(list) ? list.map(problemFromApi) : [];
}

async function apiGetProblem(problemId) {
  const problem = await apiRequest(
    `/problems/${encodeURIComponent(problemId)}`,
    {},
    "Could not load this problem"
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
    "Could not save your progress"
  );
}

function mergeProgress(local, serverItems, knownIds) {
  const merged = {
    solved: Object.assign({}, local.solved),
    code: Object.assign({}, local.code),
  };
  const serverIds = {};
  for (let i = 0; i < serverItems.length; i++) {
    const item = serverItems[i];
    serverIds[item.problemId] = true;
    if (typeof item.code === "string") {
      merged.code[item.problemId] = item.code;
    }
    if (item.solved === true) {
      merged.solved[item.problemId] = true;
    }
  }

  const uploads = [];
  const problemIds = {};
  const localCodeKeys = Object.keys(local.code);
  for (let i = 0; i < localCodeKeys.length; i++) {
    problemIds[localCodeKeys[i]] = true;
  }
  const localSolvedKeys = Object.keys(local.solved);
  for (let i = 0; i < localSolvedKeys.length; i++) {
    problemIds[localSolvedKeys[i]] = true;
  }

  const allProblemIds = Object.keys(problemIds);
  for (let i = 0; i < allProblemIds.length; i++) {
    const problemId = allProblemIds[i];
    if (knownIds[problemId] !== true) {
      continue;
    }
    let server = undefined;
    for (let j = 0; j < serverItems.length; j++) {
      if (serverItems[j].problemId === problemId) {
        server = serverItems[j];
        break;
      }
    }
    const fields = {};
    if (serverIds[problemId] !== true) {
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
  return { merged: merged, uploads: uploads };
}

function Message({ children }) {
  return (
    <Box color={theme.muted} fontSize="14px">
      {children}
    </Box>);

}

export default function Coder() {
  const auth = useAuth();
  const username = usernameFromUser(auth.user);
  const [searchParams, setSearchParams] = useSearchParams();
  const listKey = `problems:${username}`;

  const cachedList = peekCache(listKey);
  const [problems, setProblems] = useState(() =>
  cachedList === undefined ? [] : cachedList
  );
  const [progress, setProgress] = useState(() => loadProgress(username));
  const [ready, setReady] = useState(cachedList !== undefined);
  const [attempt, setAttempt] = useState(0);
  const [problemsError, setProblemsError] = useState("");
  const [errorText, setErrorText] = useState("");
  const [openProblem, setOpenProblem] = useState(null);
  const [openError, setOpenError] = useState(null);

  const problemId = searchParams.get("problem") || "";
  const detailKey = `problem:${username}:${problemId}`;

  useEffect(() => {
    let cancelled = false;

    async function load() {
      const local = loadProgress(username);

      const listRequest = apiGetProblems();
      const progressRequest = apiGetProgress();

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

      if (hasPendingWrites()) {
        setProblems(list);
        setProblemsError("");
        setReady(true);
        return;
      }

      const knownIds = {};
      for (let i = 0; i < list.length; i++) {
        knownIds[list[i].id] = true;
      }
      let serverItems = [];
      if (Array.isArray(items)) {
        serverItems = items;
      }
      const mergeResult = mergeProgress(local, serverItems, knownIds);
      const merged = mergeResult.merged;
      const uploads = mergeResult.uploads;
      setProblems(list);
      setProblemsError("");
      setProgress(merged);
      saveProgress(username, merged);
      setReady(true);

      try {
        for (let i = 0; i < uploads.length; i++) {
          const id = uploads[i][0];
          const fields = uploads[i][1];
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

  useEffect(() => {
    if (problemId === "") {
      return;
    }
    let cancelled = false;
    apiGetProblem(problemId).
    then((problem) => {
      putCache(detailKey, problem);
      if (cancelled === false) {
        setOpenProblem(problem);
      }
    }).
    catch((err) => {
      if (cancelled === false) {
        setOpenError({
          id: problemId,
          message: errorMessage(err, "Could not load this problem")
        });
      }
    });
    return () => {
      cancelled = true;
    };
  }, [problemId, detailKey]);

  function updateProgress(change) {
    setProgress(function (current) {
      const next = change(current);
      saveProgress(username, next);
      return next;
    });
  }

  function saveToServer(id, fields) {
    writeStarted();
    return apiSaveProgress(id, fields)
      .then(function () {
        setErrorText("");
      })
      .catch(function (err) {
        setErrorText(errorMessage(err, "Could not save your progress"));
      })
      .finally(writeFinished);
  }

  function saveCode(id, code) {
    updateProgress(function (current) {
      if (current.code[id] === code) {
        return current;
      }
      const nextCode = Object.assign({}, current.code);
      nextCode[id] = code;
      return Object.assign({}, current, { code: nextCode });
    });

    if (codeTimers[id] !== undefined) {
      clearTimeout(codeTimers[id]);
    } else {
      writeStarted();
    }
    codeTimers[id] = setTimeout(function () {
      delete codeTimers[id];
      saveToServer(id, { code }).finally(writeFinished);
    }, CODE_SAVE_DELAY_MS);
  }

  function markSolved(id) {
    updateProgress(function (current) {
      const nextSolved = Object.assign({}, current.solved);
      nextSolved[id] = true;
      return Object.assign({}, current, { solved: nextSolved });
    });
    saveToServer(id, { solved: true });
  }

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
          }}>
          
          Try again
        </Button>
      </Box>);

  }

  const notice =
  errorText === "" ? null :
  <Box color="#b42318" fontSize="sm" marginBottom="0.75rem">
        {errorText}
      </Box>;

  if (problemId === "") {
    return (
      <Box>
        {notice}
        <ProblemList
          problems={problems}
          solved={progress.solved}
          onOpen={(id) => setSearchParams({ problem: id })} />
        
      </Box>);

  }

  const shownProblem =
  openProblem !== null && openProblem.id === problemId ?
  openProblem :
  peekCache(detailKey);

  if (shownProblem !== undefined && shownProblem !== null) {
    return (
      <Box>
        {notice}
        <Workspace
          key={shownProblem.id}
          problem={shownProblem}
          savedCode={progress.code[shownProblem.id]}
          onCodeChange={saveCode}
          onSolved={markSolved}
          onBack={function () {
            setSearchParams({});
          }}
        />
      </Box>);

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
          onClick={() => setSearchParams({})}>
          
          Back to all problems
        </Button>
      </Box>);

  }

  return <Message>Loading problem...</Message>;
}
