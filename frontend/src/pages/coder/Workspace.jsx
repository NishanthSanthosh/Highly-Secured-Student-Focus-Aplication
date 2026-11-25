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
import { DifficultyChip, TagList, dark } from "./ui";

const monoFont = "Consolas, 'Courier New', monospace";

function paramNames(problem) {
  const match = problem.starterCode.match(/function\s+\w+\s*\(([^)]*)\)/);
  if (match === null) {
    return [];
  }
  return match[1]
    .split(",")
    .map((name) => name.trim())
    .filter((name) => name !== "");
}

function inputLines(problem, args) {
  const names = paramNames(problem);
  return args.map((value, index) => {
    const name = names[index] === undefined ? `arg${index + 1}` : names[index];
    return `${name} = ${formatValue(value)}`;
  });
}

// The problem statement, examples and limits are explained by the tutor chat.
// ---------- output area (dark, under the editor) ----------

function OutputBlock({ label, children, color }) {
  return (
    <Box marginBottom="0.7rem">
      <Box fontSize="11px" fontWeight="700" letterSpacing="0.06em" color={dark.muted} marginBottom="0.2rem">
        {label}
      </Box>
      <Box
        as="pre"
        background={dark.panel}
        border={"1px solid " + dark.line}
        borderRadius="8px"
        padding="0.5rem 0.75rem"
        fontFamily={monoFont}
        fontSize="13px"
        color={color === undefined ? dark.text : color}
        whiteSpace="pre-wrap"
        wordBreak="break-word"
        margin="0"
      >
        {children}
      </Box>
    </Box>
  );
}

function CaseDetails({ problem, item, showOutput }) {
  return (
    <Box>
      <OutputBlock label="INPUT">
        {inputLines(problem, item.input).join("\n")}
      </OutputBlock>
      {showOutput && item.message !== "" ? (
        <OutputBlock label="ERROR" color={dark.bad}>
          {item.message}
        </OutputBlock>
      ) : null}
      {showOutput && item.output !== "" ? (
        <OutputBlock
          label="YOUR ANSWER"
          color={item.status === "passed" ? dark.good : dark.bad}
        >
          {item.output}
        </OutputBlock>
      ) : null}
      <OutputBlock label="EXPECTED">{formatValue(item.expected)}</OutputBlock>
      {showOutput && item.logs.length > 0 ? (
        <OutputBlock label="YOUR PRINTS">{item.logs.join("\n")}</OutputBlock>
      ) : null}
    </Box>
  );
}

function CaseTabs({ problem, cases, selected, onSelect, showOutput }) {
  const item = cases[Math.min(selected, cases.length - 1)];
  return (
    <Box>
      <Flex gap="0.4rem" wrap="wrap" marginBottom="0.8rem">
        {cases.map((entry, index) => {
          const active = index === selected;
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
              border={"1px solid " + (active ? dark.muted : dark.line)}
              background={active ? dark.panel : "transparent"}
              color={dark.text}
              onClick={() => onSelect(index)}
            >
              <Box width="8px" height="8px" borderRadius="50%" background={dot} />
              Sample {index + 1}
            </Button>
          );
        })}
      </Flex>
      <CaseDetails problem={problem} item={item} showOutput={showOutput} />
    </Box>
  );
}

function Output({ problem, running, result, mode, selected, onSelect }) {
  if (running) {
    return <Box color={dark.muted} fontSize="14px">Running...</Box>;
  }

  if (result === null) {
    const preview = problem.tests.slice(0, problem.sampleCount).map((test, index) => ({
      index,
      status: "skipped",
      input: test.args,
      expected: test.expected,
      output: "",
      logs: [],
      message: "",
    }));
    return (
      <Box>
        <Box fontSize="13px" color={dark.muted} marginBottom="0.8rem">
          Press <b>Run samples</b> to try your code on these. <b>Check all</b>{" "}
          also tries hidden cases.
        </Box>
        <CaseTabs
          problem={problem}
          cases={preview}
          selected={selected}
          onSelect={onSelect}
          showOutput={false}
        />
      </Box>
    );
  }

  const good = result.status === "Accepted";
  let detail = null;
  if (result.status === "Compile Error") {
    detail = <OutputBlock label="PROBLEM" color={dark.bad}>{result.message}</OutputBlock>;
  } else if (mode === "run") {
    detail = (
      <CaseTabs
        problem={problem}
        cases={result.cases}
        selected={selected}
        onSelect={onSelect}
        showOutput={true}
      />
    );
  } else if (result.failedCase !== null) {
    detail = <CaseDetails problem={problem} item={result.failedCase} showOutput={true} />;
  }

  return (
    <Box>
      <Flex
        align="center"
        gap="0.9rem"
        wrap="wrap"
        marginBottom="0.9rem"
        padding="0.6rem 0.9rem"
        borderRadius="10px"
        background={good ? "rgba(74, 222, 128, 0.12)" : "rgba(248, 113, 113, 0.12)"}
      >
        <Box fontSize="16px" fontWeight="800" color={good ? dark.good : dark.bad}>
          {result.status}
        </Box>
        {result.status === "Compile Error" ? null : (
          <Box fontSize="13px" color={dark.muted}>
            {result.passed} of {result.total} passed Â· {Math.round(result.ms)} ms
          </Box>
        )}
      </Flex>
      {detail}
    </Box>
  );
}

// What the tutor is told about the latest run: the result, and the first
// failing case (which is already on the student's screen).
function runSummary(problem, result) {
  if (result === null) {
    return undefined;
  }
  let detail = "";
  if (result.status === "Compile Error") {
    detail = result.message;
  } else if (result.failedCase !== null && result.failedCase !== undefined) {
    const item = result.failedCase;
    detail = [
      inputLines(problem, item.input).join(", "),
      "expected: " + formatValue(item.expected),
      item.message !== "" ? "error: " + item.message : "got: " + item.output,
    ].join("\n");
  }
  return {
    status: result.status,
    passed: result.passed === undefined ? 0 : result.passed,
    total: result.total === undefined ? 0 : result.total,
    detail,
  };
}

// ---------- page ----------

function ToolbarButton({ children, onClick, disabled, title, solid }) {
  return (
    <Button
      variant="plain"
      height="auto"
      minWidth="auto"
      padding="0.4rem 0.95rem"
      borderRadius="999px"
      fontSize="13px"
      fontWeight="700"
      gap="0.4rem"
      border={"1px solid " + (solid ? theme.brand : dark.muted)}
      background={solid ? theme.brand : "transparent"}
      color={solid ? "white" : dark.text}
      _hover={{ background: solid ? theme.brandHover : dark.panel }}
      disabled={disabled}
      title={title}
      onClick={onClick}
    >
      {children}
    </Button>
  );
}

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

  // Keep the student's work between visits.
  useEffect(() => {
    const timer = setTimeout(() => onCodeChange(problem.id, code), 400);
    return () => clearTimeout(timer);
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
      code,
      problem,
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
        <Box fontSize="24px" fontWeight="800" color={theme.text} marginRight="0.4rem">
          {problem.title}
        </Box>
        <DifficultyChip difficulty={problem.difficulty} />
        <TagList tags={problem.tags} />
      </Flex>

      <Box
        display="grid"
        gridTemplateColumns={{ base: "minmax(0, 1fr)", xl: "minmax(0, 1.6fr) minmax(340px, 1fr)" }}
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
            <ToolbarButton
              disabled={running}
              title="Ctrl/Cmd + Enter"
              onClick={() => execute("run")}
            >
              <FiPlay /> Run samples
            </ToolbarButton>
            <ToolbarButton
              solid
              disabled={running}
              title="Ctrl/Cmd + Shift + Enter"
              onClick={() => execute("submit")}
            >
              <FiCheckCircle /> Check all
            </ToolbarButton>
          </Flex>
        </Flex>

        <CodeEditor
          value={code}
          onChange={setCode}
          onRun={() => execute("run")}
          onSubmit={() => execute("submit")}
          height="340px"
        />

        <Box
          padding="1rem 1.1rem 0.5rem"
          minHeight="150px"
          borderTop={"1px solid " + dark.line}
        >
          <Output
            problem={problem}
            running={running}
            result={result}
            mode={mode}
            selected={selected}
            onSelect={setSelected}
          />
        </Box>
      </Box>

      {/* The chat sits beside the editor and is as tall as the editor column. */}
      <Box position="relative" minHeight="560px">
        <Box position="absolute" top="0" right="0" bottom="0" left="0">
          <Tutor
            problemId={problem.id}
            getContext={() => ({ code, lastRun: runSummary(problem, result) })}
          />
        </Box>
      </Box>
      </Box>
    </Box>
  );
}
