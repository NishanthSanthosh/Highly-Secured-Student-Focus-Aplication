import { Box } from "@chakra-ui/react";
import { theme } from "@/theme";

export const difficultyStyles = {
  Easy: { bg: "#dcfce7", text: "#15803d" },
  Medium: { bg: "#fef3c7", text: "#b45309" },
  Hard: { bg: "#fee2e2", text: "#b91c1c" },
};

// Colors for the dark editor and output area.
export const dark = {
  bg: "#1f1b18",
  panel: "#2a2521",
  line: "#3d3630",
  text: "#f5efe9",
  muted: "#a8998b",
  good: "#4ade80",
  bad: "#f87171",
};

export function DifficultyChip({ difficulty }) {
  const style = difficultyStyles[difficulty];
  return (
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
      {difficulty}
    </Box>
  );
}

export function TagList({ tags }) {
  return (
    <>
      {tags.map((tag) => (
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
      ))}
    </>
  );
}

// Shows `code` segments from text written with backticks.
export function RichText({ text }) {
  const parts = text.split("`");
  return parts.map((part, index) => {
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
        fontFamily="Consolas, 'Courier New', monospace"
      >
        {part}
      </Box>
    );
  });
}
