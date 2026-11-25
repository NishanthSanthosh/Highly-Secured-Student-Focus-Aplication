import { useState } from "react";
import { Box, Button, Flex } from "@chakra-ui/react";
import { FiCheck } from "react-icons/fi";
import { theme } from "@/theme";
import { DifficultyChip, TagList } from "./ui";

const filters = ["All", "Easy", "Medium", "Hard"];

export default function ProblemList({ problems, solved, onOpen }) {
  const [filter, setFilter] = useState("All");

  const shown = problems.filter((problem) => {
    return filter === "All" || problem.difficulty === filter;
  });
  const solvedCount = problems.filter((problem) => solved[problem.id]).length;
  const percent =
    problems.length === 0 ? 0 : Math.round((solvedCount / problems.length) * 100);

  return (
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
          {filters.map((name) => {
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
                border={"1px solid " + (active ? theme.brand : theme.line)}
                background={active ? theme.brand : "white"}
                color={active ? "white" : theme.text}
                onClick={() => setFilter(name)}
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
        {shown.map((problem) => {
          const isSolved = solved[problem.id] === true;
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
              border={"1px solid " + (isSolved ? "#86efac" : theme.line)}
              borderRadius="16px"
              cursor="pointer"
              transition="transform 0.12s, box-shadow 0.12s"
              _hover={{
                transform: "translateY(-2px)",
                boxShadow: "0 6px 18px rgba(194, 65, 12, 0.12)",
              }}
              onClick={() => onOpen(problem.id)}
            >
              <Flex width="100%" align="center" justify="space-between">
                <DifficultyChip difficulty={problem.difficulty} />
                {isSolved ? (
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
                ) : null}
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
                <TagList tags={problem.tags} />
              </Flex>
            </Flex>
          );
        })}
      </Box>
    </Box>
  );
}
