import { useEffect, useRef, useState } from "react";
import { Box, Button, Flex, Textarea } from "@chakra-ui/react";
import { FiSend, FiTrash2 } from "react-icons/fi";
import { useAuth } from "react-oidc-context";
import { apiRequest, errorMessage } from "@/api/client";
import { peekCache, putCache, writeFinished, writeStarted } from "@/api/cache";
import { usernameFromUser } from "@/auth/cognito";
import { theme } from "@/theme";

const monoFont = "Consolas, 'Courier New', monospace";
const MAX_MESSAGE = 2000;

const QUICK_PROMPTS = [
  "Explain this problem to me",
  "Give examples",
  "Give me a hint",
  "What is wrong with my code?",
];

function nowSeconds() {
  return Math.floor(Date.now() / 1000);
}

function apiGetChat(problemId) {
  return apiRequest(
    `/tutor/${encodeURIComponent(problemId)}`,
    {},
    "Could not load your chat",
  );
}

function apiAsk(problemId, body) {
  return apiRequest(
    `/tutor/${encodeURIComponent(problemId)}`,
    { method: "POST", body: JSON.stringify(body) },
    "The tutor could not answer",
  );
}

function apiClearChat(problemId) {
  return apiRequest(
    `/tutor/${encodeURIComponent(problemId)}`,
    { method: "DELETE" },
    "Could not start a new chat",
  );
}

// ---------- showing a message ----------

// `code` pieces inside a paragraph.
function inlineParts(line) {
  return line.split("`").map((part, index) => {
    if (index % 2 === 0) {
      return part;
    }
    return (
      <Box
        as="code"
        key={index}
        background={theme.brandSoft}
        color={theme.brandHover}
        padding="0.05rem 0.35rem"
        borderRadius="4px"
        fontSize="0.9em"
        fontFamily={monoFont}
      >
        {part}
      </Box>
    );
  });
}

// Shows text with ``` fenced blocks as code and blank lines as paragraphs.
// Everything is rendered as plain text, never as HTML.
function MessageText({ text }) {
  const pieces = text.split("```");
  return pieces.map((piece, index) => {
    if (index % 2 === 1) {
      // Drop the language name that follows the opening fence.
      const code = piece.replace(/^[a-zA-Z]*\n/, "").replace(/\n$/, "");
      return (
        <Box
          as="pre"
          key={index}
          color={theme.text}
          background={theme.panel}
          border={"1px solid " + theme.line}
          borderRadius="8px"
          padding="0.5rem 0.75rem"
          margin="0.4rem 0"
          fontFamily={monoFont}
          fontSize="13px"
          whiteSpace="pre-wrap"
          wordBreak="break-word"
        >
          {code}
        </Box>
      );
    }
    return piece
      .split(/\n\s*\n/)
      .filter((paragraph) => paragraph.trim() !== "")
      .map((paragraph, number) => (
        <Box key={`${index}-${number}`} margin="0 0 0.45rem" whiteSpace="pre-wrap">
          {inlineParts(paragraph.trim())}
        </Box>
      ));
  });
}

function Bubble({ message }) {
  const mine = message.role === "user";
  return (
    <Flex justify={mine ? "flex-end" : "flex-start"} marginBottom="0.6rem">
      <Box
        maxWidth="92%"
        padding="0.55rem 0.8rem"
        borderRadius="12px"
        fontSize="14px"
        lineHeight="1.6"
        background={mine ? theme.brandSoft : theme.panel}
        border={"1px solid " + theme.line}
        color={theme.text}
        wordBreak="break-word"
      >
        <MessageText text={message.text} />
      </Box>
    </Flex>
  );
}

// ---------- the panel ----------

// Fills the box it is placed in (the page puts it beside the editor).
// `getContext` returns the student's current code and latest run, read only
// when a question is sent.
export default function Tutor({ problemId, getContext }) {
  const auth = useAuth();
  const cacheKey = `tutor:${usernameFromUser(auth.user)}:${problemId}`;
  const cached = peekCache(cacheKey);
  const [messages, setMessages] = useState(() => (cached === undefined ? [] : cached));
  const [loading, setLoading] = useState(cached === undefined);
  const [sending, setSending] = useState(false);
  const [input, setInput] = useState("");
  const [errorText, setErrorText] = useState("");
  const busyRef = useRef(false);
  const listRef = useRef(null);

  // The saved chat for this problem.
  useEffect(() => {
    let cancelled = false;
    apiGetChat(problemId)
      .then((data) => {
        if (cancelled || busyRef.current) {
          return;
        }
        const saved = Array.isArray(data.messages) ? data.messages : [];
        setMessages(saved);
        putCache(cacheKey, saved);
      })
      .catch((err) => {
        if (cancelled === false) {
          setErrorText(errorMessage(err, "Could not load your chat"));
        }
      })
      .finally(() => {
        if (cancelled === false) {
          setLoading(false);
        }
      });
    return () => {
      cancelled = true;
    };
  }, [problemId, cacheKey]);

  // Keep the newest message in view.
  useEffect(() => {
    if (listRef.current !== null) {
      listRef.current.scrollTop = listRef.current.scrollHeight;
    }
  }, [messages, sending]);

  async function send(rawText) {
    const message = rawText.trim();
    if (message === "" || busyRef.current) {
      return;
    }
    if (message.length > MAX_MESSAGE) {
      setErrorText(`Please keep questions under ${MAX_MESSAGE} characters.`);
      return;
    }

    busyRef.current = true;
    writeStarted();
    setErrorText("");
    setInput("");
    setSending(true);
    const asked = { role: "user", text: message, at: nowSeconds() };
    setMessages((current) => [...current, asked]);

    try {
      const context = getContext();
      const data = await apiAsk(problemId, { message, ...context });
      setMessages((current) => {
        const next = [...current, data.reply];
        putCache(cacheKey, next);
        return next;
      });
    } catch (err) {
      // Take the question back so it can be sent again.
      setMessages((current) => current.filter((item) => item !== asked));
      setInput(message);
      setErrorText(errorMessage(err, "The tutor could not answer"));
    } finally {
      busyRef.current = false;
      writeFinished();
      setSending(false);
    }
  }

  async function startNewChat() {
    if (busyRef.current || messages.length === 0) {
      return;
    }
    if (window.confirm("Delete this chat and start a new one?") === false) {
      return;
    }
    busyRef.current = true;
    writeStarted();
    setErrorText("");
    try {
      await apiClearChat(problemId);
      setMessages([]);
      putCache(cacheKey, []);
    } catch (err) {
      setErrorText(errorMessage(err, "Could not start a new chat"));
    } finally {
      busyRef.current = false;
      writeFinished();
    }
  }

  return (
    <Flex
      direction="column"
      height="100%"
      background={theme.card}
      borderRadius="16px"
      overflow="hidden"
      border={"1px solid " + theme.line}
    >
      <Flex
        align="center"
        justify="space-between"
        gap="0.5rem"
        padding="0.6rem 0.9rem"
        background={theme.panel}
        borderBottom={"1px solid " + theme.line}
      >
        <Flex align="baseline" gap="0.5rem" wrap="wrap">
          <Box fontSize="13px" fontWeight="700" color={theme.text}>
            Ask the tutor
          </Box>
          <Box fontSize="12px" color={theme.muted}>
            hints and explanations
          </Box>
        </Flex>
        {messages.length > 0 ? (
          <Button
            variant="plain"
            height="auto"
            minWidth="auto"
            padding="0"
            fontSize="12px"
            color={theme.muted}
            gap="0.3rem"
            onClick={startNewChat}
          >
            <FiTrash2 /> New chat
          </Button>
        ) : null}
      </Flex>

      <Box ref={listRef} flex="1" minHeight="0" overflowY="auto" padding="0.9rem 1rem 0.4rem">
        {loading ? (
          <Box color={theme.muted} fontSize="13px">
            Loading your chat...
          </Box>
        ) : null}
        {messages.map((message, index) => (
          <Bubble key={`${message.at}-${index}`} message={message} />
        ))}
        {sending ? (
          <Box color={theme.muted} fontSize="13px" marginBottom="0.6rem">
            Thinking...
          </Box>
        ) : null}
      </Box>

      {errorText !== "" ? (
        <Box color={"#b42318"} fontSize="13px" padding="0 1rem 0.5rem">
          {errorText}
        </Box>
      ) : null}

      <Flex gap="0.4rem" wrap="wrap" padding="0 1rem 0.6rem">
        {QUICK_PROMPTS.map((prompt) => (
          <Button
            key={prompt}
            variant="plain"
            height="auto"
            minWidth="auto"
            padding="0.2rem 0.7rem"
            borderRadius="999px"
            fontSize="12px"
            fontWeight="600"
            border={"1px solid " + theme.line}
            color={theme.text}
            disabled={sending}
            _hover={{ background: theme.brandSoft }}
            onClick={() => send(prompt)}
          >
            {prompt}
          </Button>
        ))}
      </Flex>

      <Flex
        gap="0.5rem"
        align="flex-end"
        padding="0.6rem 1rem 0.9rem"
        borderTop={"1px solid " + theme.line}
      >
        <Textarea
          value={input}
          onChange={(event) => setInput(event.target.value)}
          onKeyDown={(event) => {
            if (event.key === "Enter" && event.shiftKey === false) {
              event.preventDefault();
              send(input);
            }
          }}
          placeholder="Ask a question (Enter to send)"
          rows={2}
          maxLength={MAX_MESSAGE}
          resize="none"
          fontSize="14px"
          color={theme.text}
          background={theme.card}
          border={"1px solid " + theme.line}
          borderRadius="10px"
          _placeholder={{ color: theme.muted }}
        />
        <Button
          variant="plain"
          height="auto"
          minWidth="auto"
          padding="0.55rem 0.95rem"
          borderRadius="999px"
          fontSize="13px"
          fontWeight="700"
          gap="0.4rem"
          background={theme.brand}
          color="white"
          disabled={sending || input.trim() === ""}
          onClick={() => send(input)}
        >
          <FiSend /> Send
        </Button>
      </Flex>
    </Flex>
  );
}
