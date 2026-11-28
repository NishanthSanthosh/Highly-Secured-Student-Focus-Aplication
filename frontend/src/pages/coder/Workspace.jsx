import { useEffect, useState } from "react";
import { Box, Button, Flex } from "@chakra-ui/react";
import {
  FiArrowLeft,
  FiPlay,
  FiRotateCcw,
  FiCheckCircle,
} from "react-icons/fi";
import { theme } from "@/theme";
import CodeEditor from "./CodeEditor";
import Tutor from "./Tutor";
import { formatValue, runTests } from "./runner";
import { dark } from "./ui";

const monoFont = "Consolas, 'Courier New', monospace";
const difficultyStyles = {
  Easy: { bg: "#dcfce7", text: "#15803d" },
  Medium: { bg: "#fef3c7", text: "#b45309" },
  Hard: { bg: "#fee2e2", text: "#b91c1c" },
};

export default function Workspace({
  problem,
  savedCode,
  onCodeChange,
  onSolved,
  onBack,
}) {
  const [code, setCode] = useState(
    savedCode === undefined ? problem.starterCode : savedCode,
  );
  const [running, setRunning] = useState(false);
  const [result, setResult] = useState(null);
  const [mode, setMode] = useState("run");
  const [selected, setSelected] = useState(0);

  useEffect(() => {
    const timer = setTimeout(function () {
      onCodeChange(problem.id, code);
    }, 400);
    return function () {
      clearTimeout(timer);
    };
  }, [code, problem.id, onCodeChange]);

  async function execute(nextMode) {
    if (running) {
      return;
    }
    setRunning(true);
    setMode(nextMode);
    setSelected(0);
    const submitting = nextMode === "submit";
    const outcome = await runTests({
      code: code,
      problem: problem,
      tests: submitting
        ? problem.tests
        : problem.tests.slice(0, problem.sampleCount),
      stopOnFail: submitting,
    });
    setResult(outcome);
    setRunning(false);

    if (submitting && outcome.status === "Accepted") {
      onSolved(problem.id);
    } else if (outcome.failedCase !== null && nextMode === "run") {
      setSelected(outcome.failedCase.index);
    }
  }

  function reset() {
    if (window.confirm("Replace your code with the starting template?")) {
      setCode(problem.starterCode);
      setResult(null);
    }
  }

  function paramNames() {
    const match = problem.starterCode.match(/function\s+\w+\s*\(([^)]*)\)/);
    if (match === null) {
      return [];
    }
    const parts = match[1].split(",");
    const names = [];
    for (let i = 0; i < parts.length; i++) {
      const name = parts[i].trim();
      if (name !== "") {
        names.push(name);
      }
    }
    return names;
  }

  function inputText(args) {
    const names = paramNames();
    const lines = [];
    for (let i = 0; i < args.length; i++) {
      const name = names[i] === undefined ? "arg" + (i + 1) : names[i];
      lines.push(name + " = " + formatValue(args[i]));
    }
    return lines.join("\n");
  }

  function runSummary() {
    if (result === null) {
      return undefined;
    }
    let detail = "";
    if (result.status === "Compile Error") {
      detail = result.message;
    } else if (result.failedCase !== null && result.failedCase !== undefined) {
      const item = result.failedCase;
      detail = [
        inputText(item.input).split("\n").join(", "),
        "expected: " + formatValue(item.expected),
        item.message !== "" ? "error: " + item.message : "got: " + item.output,
      ].join("\n");
    }
    return {
      status: result.status,
      passed: result.passed === undefined ? 0 : result.passed,
      total: result.total === undefined ? 0 : result.total,
      detail: detail,
    };
  }

  const difficultyStyle =
    difficultyStyles[problem.difficulty] || difficultyStyles.Easy;
  const previewCases = [];
  for (let i = 0; i < problem.sampleCount; i++) {
    const test = problem.tests[i];
    previewCases.push({
      index: i,
      status: "skipped",
      input: test.args,
      expected: test.expected,
      output: "",
      logs: [],
      message: "",
    });
  }

  const casesToShow =
    result === null
      ? previewCases
      : mode === "run"
        ? result.cases
        : result.failedCase !== null
          ? [result.failedCase]
          : [];
  const showOutput = result !== null;
  const activeIndex =
    casesToShow.length === 0
      ? 0
      : Math.min(selected, casesToShow.length - 1);
  const activeCase =
    casesToShow.length === 0 ? null : casesToShow[activeIndex];
  const good = result !== null && result.status === "Accepted";

  return (
    <Box maxWidth="1500px">
      <Button
        variant="plain"
        height="auto"
        minWidth="auto"
        padding="0"
        marginBottom="0.7rem"
        fontSize="13px"
        fontWeight="600"
        color={theme.brand}
        gap="0.35rem"
        onClick={onBack}
      >
        <FiArrowLeft /> All problems
      </Button>

      <Flex align="center" gap="0.6rem" wrap="wrap" marginBottom="1rem">
        <Box
          fontSize="24px"
          fontWeight="800"
          color={theme.text}
          marginRight="0.4rem"
        >
          {problem.title}
        </Box>
        <Box
          as="span"
          display="inline-block"
          padding="0.1rem 0.6rem"
          borderRadius="999px"
          fontSize="12px"
          fontWeight="700"
          background={difficultyStyle.bg}
          color={difficultyStyle.text}
        >
          {problem.difficulty}
        </Box>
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

      <Box
        display="grid"
        gridTemplateColumns={{
          base: "minmax(0, 1fr)",
          xl: "minmax(0, 1.6fr) minmax(340px, 1fr)",
        }}
        gap="1rem"
        alignItems="stretch"
      >
        <Box
          minWidth="0"
          background={dark.bg}
          borderRadius="16px"
          overflow="hidden"
          border={"1px solid " + dark.line}
        >
          <Flex
            align="center"
            justify="space-between"
            wrap="wrap"
            gap="0.5rem"
            padding="0.6rem 0.9rem"
            background={dark.panel}
            borderBottom={"1px solid " + dark.line}
          >
            <Flex align="center" gap="0.8rem">
              <Box fontSize="13px" fontWeight="700" color={dark.text}>
                JavaScript
              </Box>
              <Button
                variant="plain"
                height="auto"
                minWidth="auto"
                padding="0"
                fontSize="12px"
                color={dark.muted}
                gap="0.3rem"
                onClick={reset}
              >
                <FiRotateCcw /> Start over
              </Button>
            </Flex>
            <Flex gap="0.5rem">
              <Button
                variant="plain"
                height="auto"
                minWidth="auto"
                padding="0.4rem 0.95rem"
                borderRadius="999px"
                fontSize="13px"
                fontWeight="700"
                gap="0.4rem"
                border={"1px solid " + dark.muted}
                background="transparent"
                color={dark.text}
                _hover={{ background: dark.panel }}
                disabled={running}
                title="Ctrl/Cmd + Enter"
                onClick={function () {
                  execute("run");
                }}
              >
                <FiPlay /> Run samples
              </Button>
              <Button
                variant="plain"
                height="auto"
                minWidth="auto"
                padding="0.4rem 0.95rem"
                borderRadius="999px"
                fontSize="13px"
                fontWeight="700"
                gap="0.4rem"
                border={"1px solid " + theme.brand}
                background={theme.brand}
                color="white"
                _hover={{ background: theme.brandHover }}
                disabled={running}
                title="Ctrl/Cmd + Shift + Enter"
                onClick={function () {
                  execute("submit");
                }}
              >
                <FiCheckCircle /> Check all
              </Button>
            </Flex>
          </Flex>

          <CodeEditor
            value={code}
            onChange={setCode}
            onRun={function () {
              execute("run");
            }}
            onSubmit={function () {
              execute("submit");
            }}
            height="340px"
          />

          <Box
            padding="1rem 1.1rem 0.5rem"
            minHeight="150px"
            borderTop={"1px solid " + dark.line}
          >
            {running && (
              <Box color={dark.muted} fontSize="14px">
                Running...
              </Box>
            )}

            {running === false && result === null && (
              <Box>
                <Box fontSize="13px" color={dark.muted} marginBottom="0.8rem">
                  Press <b>Run samples</b> to try your code on these.{" "}
                  <b>Check all</b> also tries hidden cases.
                </Box>
              </Box>
            )}

            {running === false && result !== null && (
              <Flex
                align="center"
                gap="0.9rem"
                wrap="wrap"
                marginBottom="0.9rem"
                padding="0.6rem 0.9rem"
                borderRadius="10px"
                background={
                  good
                    ? "rgba(74, 222, 128, 0.12)"
                    : "rgba(248, 113, 113, 0.12)"
                }
              >
                <Box
                  fontSize="16px"
                  fontWeight="800"
                  color={good ? dark.good : dark.bad}
                >
                  {result.status}
                </Box>
                {result.status !== "Compile Error" && (
                  <Box fontSize="13px" color={dark.muted}>
                    {result.passed} of {result.total} passed ·{" "}
                    {Math.round(result.ms)} ms
                  </Box>
                )}
              </Flex>
            )}

            {running === false &&
              result !== null &&
              result.status === "Compile Error" && (
                <Box marginBottom="0.7rem">
                  <Box
                    fontSize="11px"
                    fontWeight="700"
                    letterSpacing="0.06em"
                    color={dark.muted}
                    marginBottom="0.2rem"
                  >
                    PROBLEM
                  </Box>
                  <Box
                    as="pre"
                    background={dark.panel}
                    border={"1px solid " + dark.line}
                    borderRadius="8px"
                    padding="0.5rem 0.75rem"
                    fontFamily={monoFont}
                    fontSize="13px"
                    color={dark.bad}
                    whiteSpace="pre-wrap"
                    wordBreak="break-word"
                    margin="0"
                  >
                    {result.message}
                  </Box>
                </Box>
              )}

            {running === false &&
              (result === null ||
                (result.status !== "Compile Error" &&
                  (mode === "run" || result.failedCase !== null))) &&
              activeCase !== null && (
                <Box>
                  <Flex gap="0.4rem" wrap="wrap" marginBottom="0.8rem">
                    {casesToShow.map(function (entry, index) {
                      const active = index === activeIndex;
                      let dot = dark.line;
                      if (entry.status === "passed") {
                        dot = dark.good;
                      } else if (entry.status !== "skipped") {
                        dot = dark.bad;
                      }
                      return (
                        <Button
                          key={entry.index}
                          variant="plain"
                          height="auto"
                          minWidth="auto"
                          padding="0.2rem 0.75rem"
                          borderRadius="999px"
                          fontSize="12px"
                          fontWeight="600"
                          gap="0.4rem"
                          border={
                            "1px solid " +
                            (active ? dark.muted : dark.line)
                          }
                          background={active ? dark.panel : "transparent"}
                          color={dark.text}
                          onClick={function () {
                            setSelected(index);
                          }}
                        >
                          <Box
                            width="8px"
                            height="8px"
                            borderRadius="50%"
                            background={dot}
                          />
                          Sample {index + 1}
                        </Button>
                      );
                    })}
                  </Flex>

                  <Box marginBottom="0.7rem">
                    <Box
                      fontSize="11px"
                      fontWeight="700"
                      letterSpacing="0.06em"
                      color={dark.muted}
                      marginBottom="0.2rem"
                    >
                      INPUT
                    </Box>
                    <Box
                      as="pre"
                      background={dark.panel}
                      border={"1px solid " + dark.line}
                      borderRadius="8px"
                      padding="0.5rem 0.75rem"
                      fontFamily={monoFont}
                      fontSize="13px"
                      color={dark.text}
                      whiteSpace="pre-wrap"
                      wordBreak="break-word"
                      margin="0"
                    >
                      {inputText(activeCase.input)}
                    </Box>
                  </Box>

                  {showOutput && activeCase.message !== "" && (
                    <Box marginBottom="0.7rem">
                      <Box
                        fontSize="11px"
                        fontWeight="700"
                        letterSpacing="0.06em"
                        color={dark.muted}
                        marginBottom="0.2rem"
                      >
                        ERROR
                      </Box>
                      <Box
                        as="pre"
                        background={dark.panel}
                        border={"1px solid " + dark.line}
                        borderRadius="8px"
                        padding="0.5rem 0.75rem"
                        fontFamily={monoFont}
                        fontSize="13px"
                        color={dark.bad}
                        whiteSpace="pre-wrap"
                        wordBreak="break-word"
                        margin="0"
                      >
                        {activeCase.message}
                      </Box>
                    </Box>
                  )}

                  {showOutput && activeCase.output !== "" && (
                    <Box marginBottom="0.7rem">
                      <Box
                        fontSize="11px"
                        fontWeight="700"
                        letterSpacing="0.06em"
                        color={dark.muted}
                        marginBottom="0.2rem"
                      >
                        YOUR ANSWER
                      </Box>
                      <Box
                        as="pre"
                        background={dark.panel}
                        border={"1px solid " + dark.line}
                        borderRadius="8px"
                        padding="0.5rem 0.75rem"
                        fontFamily={monoFont}
                        fontSize="13px"
                        color={
                          activeCase.status === "passed"
                            ? dark.good
                            : dark.bad
                        }
                        whiteSpace="pre-wrap"
                        wordBreak="break-word"
                        margin="0"
                      >
                        {activeCase.output}
                      </Box>
                    </Box>
                  )}

                  <Box marginBottom="0.7rem">
                    <Box
                      fontSize="11px"
                      fontWeight="700"
                      letterSpacing="0.06em"
                      color={dark.muted}
                      marginBottom="0.2rem"
                    >
                      EXPECTED
                    </Box>
                    <Box
                      as="pre"
                      background={dark.panel}
                      border={"1px solid " + dark.line}
                      borderRadius="8px"
                      padding="0.5rem 0.75rem"
                      fontFamily={monoFont}
                      fontSize="13px"
                      color={dark.text}
                      whiteSpace="pre-wrap"
                      wordBreak="break-word"
                      margin="0"
                    >
                      {formatValue(activeCase.expected)}
                    </Box>
                  </Box>

                  {showOutput && activeCase.logs.length > 0 && (
                    <Box marginBottom="0.7rem">
                      <Box
                        fontSize="11px"
                        fontWeight="700"
                        letterSpacing="0.06em"
                        color={dark.muted}
                        marginBottom="0.2rem"
                      >
                        YOUR PRINTS
                      </Box>
                      <Box
                        as="pre"
                        background={dark.panel}
                        border={"1px solid " + dark.line}
                        borderRadius="8px"
                        padding="0.5rem 0.75rem"
                        fontFamily={monoFont}
                        fontSize="13px"
                        color={dark.text}
                        whiteSpace="pre-wrap"
                        wordBreak="break-word"
                        margin="0"
                      >
                        {activeCase.logs.join("\n")}
                      </Box>
                    </Box>
                  )}
                </Box>
              )}
          </Box>
        </Box>

        <Box position="relative" minHeight="560px">
          <Box position="absolute" top="0" right="0" bottom="0" left="0">
            <Tutor
              problemId={problem.id}
              getContext={function () {
                return { code: code, lastRun: runSummary() };
              }}
            />
          </Box>
        </Box>
      </Box>
    </Box>
  );
}
