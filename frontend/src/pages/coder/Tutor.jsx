import { useEffect, useState } from "react";
import { Box, Button, Flex, Textarea } from "@chakra-ui/react";
import { FiSend, FiTrash2 } from "react-icons/fi";
import { useAuth } from "react-oidc-context";
import { apiRequest, errorMessage } from "@/api/client";
import { peekCache, putCache } from "@/api/cache";
import { usernameFromUser } from "@/auth/cognito";
import { theme } from "@/theme";

const MAX_MESSAGE = 2000;
const QUICK_PROMPTS = [
  "Explain this problem to me",
  "Give examples",
  "Give me a hint",
  "What is wrong with my code?",
];

export default function Tutor({ problemId, getContext }) {
  const auth = useAuth();
  const cacheKey =
    "tutor:" + usernameFromUser(auth.user) + ":" + problemId;
  const cached = peekCache(cacheKey);
  const [messages, setMessages] = useState(
    cached === undefined ? [] : cached,
  );
  const [loading, setLoading] = useState(cached === undefined);
  const [sending, setSending] = useState(false);
  const [input, setInput] = useState("");
  const [errorText, setErrorText] = useState("");

  useEffect(() => {
    let cancelled = false;

    async function load() {
      try {
        const data = await apiRequest(
          "/tutor/" + encodeURIComponent(problemId),
          {},
          "Could not load your chat",
        );
        if (cancelled) {
          return;
        }
        const saved = Array.isArray(data.messages) ? data.messages : [];
        setMessages(saved);
        putCache(cacheKey, saved);
      } catch (err) {
        if (cancelled === false) {
          setErrorText(errorMessage(err, "Could not load your chat"));
        }
      } finally {
        if (cancelled === false) {
          setLoading(false);
        }
      }
    }

    load();
    return function () {
      cancelled = true;
    };
  }, [problemId, cacheKey]);

  useEffect(() => {
    const list = document.getElementById("tutor-message-list");
    if (list !== null) {
      list.scrollTop = list.scrollHeight;
    }
  }, [messages, sending]);

  async function send(rawText) {
    const message = rawText.trim();
    if (message === "" || sending) {
      return;
    }
    if (message.length > MAX_MESSAGE) {
      setErrorText(
        "Please keep questions under " + MAX_MESSAGE + " characters.",
      );
      return;
    }

    setSending(true);
    setErrorText("");
    setInput("");
    const asked = {
      role: "user",
      text: message,
      at: Math.floor(Date.now() / 1000),
    };
    const withAsked = messages.concat([asked]);
    setMessages(withAsked);

    try {
      const context = getContext();
      const data = await apiRequest(
        "/tutor/" + encodeURIComponent(problemId),
        {
          method: "POST",
          body: JSON.stringify(
            Object.assign({ message: message }, context),
          ),
        },
        "The tutor could not answer",
      );
      const next = withAsked.concat([data.reply]);
      setMessages(next);
      putCache(cacheKey, next);
    } catch (err) {
      setMessages(messages);
      setInput(message);
      setErrorText(errorMessage(err, "The tutor could not answer"));
    } finally {
      setSending(false);
    }
  }

  async function startNewChat() {
    if (sending || messages.length === 0) {
      return;
    }
    if (window.confirm("Delete this chat and start a new one?") === false) {
      return;
    }
    setSending(true);
    setErrorText("");
    try {
      await apiRequest(
        "/tutor/" + encodeURIComponent(problemId),
        { method: "DELETE" },
        "Could not start a new chat",
      );
      setMessages([]);
      putCache(cacheKey, []);
    } catch (err) {
      setErrorText(errorMessage(err, "Could not start a new chat"));
    } finally {
      setSending(false);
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
        {messages.length > 0 && (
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
        )}
      </Flex>

      <Box
        id="tutor-message-list"
        flex="1"
        minHeight="0"
        overflowY="auto"
        padding="0.9rem 1rem 0.4rem"
      >
        {loading && (
          <Box color={theme.muted} fontSize="13px">
            Loading your chat...
          </Box>
        )}

        {messages.map(function (message, index) {
          const mine = message.role === "user";
          return (
            <Flex
              key={String(message.at) + "-" + index}
              justify={mine ? "flex-end" : "flex-start"}
              marginBottom="0.6rem"
            >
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
                whiteSpace="pre-wrap"
              >
                {message.text}
              </Box>
            </Flex>
          );
        })}

        {sending && (
          <Box color={theme.muted} fontSize="13px" marginBottom="0.6rem">
            Thinking...
          </Box>
        )}
      </Box>

      {errorText !== "" && (
        <Box color="#b42318" fontSize="13px" padding="0 1rem 0.5rem">
          {errorText}
        </Box>
      )}

      <Flex gap="0.4rem" wrap="wrap" padding="0 1rem 0.6rem">
        {QUICK_PROMPTS.map(function (prompt) {
          return (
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
              onClick={function () {
                send(prompt);
              }}
            >
              {prompt}
            </Button>
          );
        })}
      </Flex>

      <Flex
        gap="0.5rem"
        align="flex-end"
        padding="0.6rem 1rem 0.9rem"
        borderTop={"1px solid " + theme.line}
      >
        <Textarea
          value={input}
          onChange={function (event) {
            setInput(event.target.value);
          }}
          onKeyDown={function (event) {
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
          onClick={function () {
            send(input);
          }}
        >
          <FiSend /> Send
        </Button>
      </Flex>
    </Flex>
  );
}
