import { useEffect, useState } from "react";
import { Box, Button, Flex } from "@chakra-ui/react";
import { FiCheck } from "react-icons/fi";
import { useSearchParams } from "react-router-dom";
import { useAuth } from "react-oidc-context";
import { usernameFromUser } from "@/auth/cognito";
import { apiRequest, errorMessage } from "@/api/client";
import { peekCache, putCache } from "@/api/cache";
import { theme } from "@/theme";
import Workspace from "./coder/Workspace";
import { loadProgress, saveProgress } from "./coder/progress";

const CODE_SAVE_DELAY_MS = 1500;
const filters = ["All", "Easy", "Medium", "Hard"];
const difficultyStyles = {
  Easy: { bg: "#dcfce7", text: "#15803d" },
  Medium: { bg: "#fef3c7", text: "#b45309" },
  Hard: { bg: "#fee2e2", text: "#b91c1c" },
};
const codeTimers = {};

export default function Coder() {
  const auth = useAuth();
  const username = usernameFromUser(auth.user);
  const [searchParams, setSearchParams] = useSearchParams();
  const listKey = "problems:" + username;

  const cachedList = peekCache(listKey);
  const [problems, setProblems] = useState(
    cachedList === undefined ? [] : cachedList,
  );
  const [progress, setProgress] = useState(loadProgress(username));
  const [ready, setReady] = useState(cachedList !== undefined);
  const [attempt, setAttempt] = useState(0);
  const [problemsError, setProblemsError] = useState("");
  const [errorText, setErrorText] = useState("");
  const [openProblem, setOpenProblem] = useState(null);
  const [openError, setOpenError] = useState(null);
  const [filter, setFilter] = useState("All");

  const problemId = searchParams.get("problem");
  const openId = problemId === null ? "" : problemId;
  const detailKey = "problem:" + username + ":" + openId;

  useEffect(() => {
    let cancelled = false;

    async function load() {
      const local = loadProgress(username);

      try {
        const listData = await apiRequest(
          "/problems",
          {},
          "Could not load the problems",
        );
        if (cancelled) {
          return;
        }

        const list = [];
        if (Array.isArray(listData)) {
          for (let i = 0; i < listData.length; i++) {
            list.push(
              Object.assign({}, listData[i], {
                id: listData[i].problemId,
              }),
            );
          }
        }
        putCache(listKey, list);

        let items = [];
        try {
          const progressData = await apiRequest(
            "/coder",
            {},
            "Could not load your progress",
          );
          if (Array.isArray(progressData)) {
            items = progressData;
          }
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

        const knownIds = {};
        for (let i = 0; i < list.length; i++) {
          knownIds[list[i].id] = true;
        }

        const merged = {
          solved: Object.assign({}, local.solved),
          code: Object.assign({}, local.code),
        };
        const serverIds = {};
        for (let i = 0; i < items.length; i++) {
          const item = items[i];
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
          const id = allProblemIds[i];
          if (knownIds[id] !== true) {
            continue;
          }

          let server = null;
          for (let j = 0; j < items.length; j++) {
            if (items[j].problemId === id) {
              server = items[j];
            }
          }

          const fields = {};
          if (serverIds[id] !== true && local.code[id] !== undefined) {
            fields.code = local.code[id];
          }
          if (
            local.solved[id] === true &&
            (server === null || server.solved !== true)
          ) {
            fields.solved = true;
          }
          if (Object.keys(fields).length > 0) {
            uploads.push({ id: id, fields: fields });
          }
        }

        setProblems(list);
        setProblemsError("");
        setProgress(merged);
        saveProgress(username, merged);
        setReady(true);

        try {
          for (let i = 0; i < uploads.length; i++) {
            await apiRequest(
              "/coder/" + encodeURIComponent(uploads[i].id),
              {
                method: "PATCH",
                body: JSON.stringify(uploads[i].fields),
              },
              "Could not save your progress",
            );
          }
        } catch (err) {
          setErrorText(errorMessage(err, "Could not save your progress"));
        }
      } catch (err) {
        if (cancelled === false) {
          setProblemsError(errorMessage(err, "Could not load the problems"));
          setReady(true);
        }
      }
    }

    load();
    return function () {
      cancelled = true;
    };
  }, [username, attempt, listKey]);

  useEffect(() => {
    if (openId === "") {
      return;
    }

    let cancelled = false;

    async function loadProblem() {
      try {
        const problem = await apiRequest(
          "/problems/" + encodeURIComponent(openId),
          {},
          "Could not load this problem",
        );
        const withId = Object.assign({}, problem, { id: problem.problemId });
        putCache(detailKey, withId);
        if (cancelled === false) {
          setOpenProblem(withId);
          setOpenError(null);
        }
      } catch (err) {
        if (cancelled === false) {
          setOpenError({
            id: openId,
            message: errorMessage(err, "Could not load this problem"),
          });
        }
      }
    }

    loadProblem();
    return function () {
      cancelled = true;
    };
  }, [openId, detailKey]);

  function updateProgress(change) {
    setProgress(function (current) {
      const next = change(current);
      saveProgress(username, next);
      return next;
    });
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
    }
    codeTimers[id] = setTimeout(function () {
      delete codeTimers[id];
      apiRequest(
        "/coder/" + encodeURIComponent(id),
        { method: "PATCH", body: JSON.stringify({ code: code }) },
        "Could not save your progress",
      )
        .then(function () {
          setErrorText("");
        })
        .catch(function (err) {
          setErrorText(errorMessage(err, "Could not save your progress"));
        });
    }, CODE_SAVE_DELAY_MS);
  }

  function markSolved(id) {
    updateProgress(function (current) {
      const nextSolved = Object.assign({}, current.solved);
      nextSolved[id] = true;
      return Object.assign({}, current, { solved: nextSolved });
    });
    apiRequest(
      "/coder/" + encodeURIComponent(id),
      { method: "PATCH", body: JSON.stringify({ solved: true }) },
      "Could not save your progress",
    )
      .then(function () {
        setErrorText("");
      })
      .catch(function (err) {
        setErrorText(errorMessage(err, "Could not save your progress"));
      });
  }

  const shown = [];
  for (let i = 0; i < problems.length; i++) {
    if (filter === "All" || problems[i].difficulty === filter) {
      shown.push(problems[i]);
    }
  }

  let solvedCount = 0;
  for (let i = 0; i < problems.length; i++) {
    if (progress.solved[problems[i].id] === true) {
      solvedCount = solvedCount + 1;
    }
  }
  const percent =
    problems.length === 0
      ? 0
      : Math.round((solvedCount / problems.length) * 100);

  const shownProblem =
    openProblem !== null && openProblem.id === openId
      ? openProblem
      : peekCache(detailKey);

  return (
    <Box>
      {ready === false && (
        <Box color={theme.muted} fontSize="14px">
          Loading...
        </Box>
      )}

      {ready && problemsError !== "" && (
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
            onClick={function () {
              setReady(false);
              setProblemsError("");
              setAttempt(attempt + 1);
            }}
          >
            Try again
          </Button>
        </Box>
      )}

      {ready && problemsError === "" && errorText !== "" && (
        <Box color="#b42318" fontSize="sm" marginBottom="0.75rem">
          {errorText}
        </Box>
      )}

      {ready && problemsError === "" && openId === "" && (
        <Box maxWidth="1000px">
          <Flex
            align="center"
            justify="space-between"
            wrap="wrap"
            gap="1rem"
            marginBottom="1.1rem"
          >
            <Box flex="1" minWidth="220px" maxWidth="360px">
              <Flex justify="space-between" fontSize="13px" color={theme.muted}>
                <Box>Your progress</Box>
                <Box fontWeight="700" color={theme.text}>
                  {solvedCount} of {problems.length}
                </Box>
              </Flex>
              <Box
                height="8px"
                borderRadius="999px"
                background={theme.brandSoft}
                marginTop="0.35rem"
                overflow="hidden"
              >
                <Box
                  height="100%"
                  width={percent + "%"}
                  background={theme.brand}
                  borderRadius="999px"
                />
              </Box>
            </Box>

            <Flex gap="0.4rem">
              {filters.map(function (name) {
                const active = filter === name;
                return (
                  <Button
                    key={name}
                    variant="plain"
                    height="auto"
                    minWidth="auto"
                    padding="0.3rem 0.85rem"
                    borderRadius="999px"
                    fontSize="13px"
                    fontWeight="600"
                    border={
                      "1px solid " + (active ? theme.brand : theme.line)
                    }
                    background={active ? theme.brand : "white"}
                    color={active ? "white" : theme.text}
                    onClick={function () {
                      setFilter(name);
                    }}
                  >
                    {name}
                  </Button>
                );
              })}
            </Flex>
          </Flex>

          <Box
            display="grid"
            gridTemplateColumns="repeat(auto-fill, minmax(280px, 1fr))"
            gap="0.9rem"
          >
            {shown.map(function (problem) {
              const isSolved = progress.solved[problem.id] === true;
              const style =
                difficultyStyles[problem.difficulty] || difficultyStyles.Easy;
              return (
                <Flex
                  key={problem.id}
                  as="button"
                  direction="column"
                  align="flex-start"
                  gap="0.7rem"
                  textAlign="left"
                  padding="1.1rem 1.15rem"
                  minHeight="140px"
                  background={theme.card}
                  border={
                    "1px solid " + (isSolved ? "#86efac" : theme.line)
                  }
                  borderRadius="16px"
                  cursor="pointer"
                  transition="transform 0.12s, box-shadow 0.12s"
                  _hover={{
                    transform: "translateY(-2px)",
                    boxShadow: "0 6px 18px rgba(194, 65, 12, 0.12)",
                  }}
                  onClick={function () {
                    setSearchParams({ problem: problem.id });
                  }}
                >
                  <Flex width="100%" align="center" justify="space-between">
                    <Box
                      as="span"
                      display="inline-block"
                      padding="0.1rem 0.6rem"
                      borderRadius="999px"
                      fontSize="12px"
                      fontWeight="700"
                      background={style.bg}
                      color={style.text}
                    >
                      {problem.difficulty}
                    </Box>
                    {isSolved && (
                      <Flex
                        align="center"
                        justify="center"
                        width="24px"
                        height="24px"
                        borderRadius="50%"
                        background="#16a34a"
                        color="white"
                      >
                        <FiCheck size={14} />
                      </Flex>
                    )}
                  </Flex>
                  <Box
                    fontWeight="700"
                    fontSize="16px"
                    lineHeight="1.3"
                    color={theme.text}
                  >
                    {problem.title}
                  </Box>
                  <Flex gap="0.35rem" wrap="wrap" marginTop="auto">
                    {(problem.tags || []).map(function (tag) {
                      return (
                        <Box
                          as="span"
                          key={tag}
                          padding="0.1rem 0.55rem"
                          borderRadius="999px"
                          fontSize="12px"
                          background={theme.panel}
                          border={"1px solid " + theme.line}
                          color={theme.muted}
                        >
                          {tag}
                        </Box>
                      );
                    })}
                  </Flex>
                </Flex>
              );
            })}
          </Box>
        </Box>
      )}

      {ready &&
        problemsError === "" &&
        openId !== "" &&
        shownProblem !== undefined &&
        shownProblem !== null && (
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
        )}

      {ready &&
        problemsError === "" &&
        openId !== "" &&
        (shownProblem === undefined || shownProblem === null) &&
        openError !== null &&
        openError.id === openId && (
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
              onClick={function () {
                setSearchParams({});
              }}
            >
              Back to all problems
            </Button>
          </Box>
        )}

      {ready &&
        problemsError === "" &&
        openId !== "" &&
        (shownProblem === undefined || shownProblem === null) &&
        (openError === null || openError.id !== openId) && (
          <Box color={theme.muted} fontSize="14px">
            Loading problem...
          </Box>
        )}
    </Box>
  );
}
