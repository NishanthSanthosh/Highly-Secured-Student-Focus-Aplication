import { Box, Flex } from "@chakra-ui/react";
import { useLocation } from "react-router-dom";
import { useAuth } from "react-oidc-context";
import { usernameFromUser } from "@/auth/cognito";
import { initialFromUsername, theme } from "@/theme";

const pageMeta = {
  "/": {
    title: "Home",
    subtitle: "Your student workspace at a glance",
  },
  "/taskmanager": {
    title: "Tasks",
    subtitle: "Plan sprints, track status, and run focus sessions",
  },
  "/budgetmanager": {
    title: "Budget",
    subtitle: "Keep semester spending visible",
  },
  "/jobtracker": {
    title: "Jobs",
    subtitle: "Follow applications from saved to offer",
  },
  "/coder": {
    title: "Editor",
    subtitle: "Practice problems and run your code",
  },
  "/habittracker": {
    title: "Habits",
    subtitle: "Build streaks one small check at a time",
  },
  "/habitTracker": {
    title: "Habits",
    subtitle: "Build streaks one small check at a time",
  },
};

export default function Header() {
  const location = useLocation();
  const auth = useAuth();
  let meta = pageMeta[location.pathname];
  if (meta === undefined) {
    meta = {
      title: "Student Focus",
      subtitle: "Stay organized through the term",
    };
  }

  const username = usernameFromUser(auth.user);
  const initial = initialFromUsername(username);

  return (
    <Flex
      as="header"
      align="center"
      justify="space-between"
      minHeight="76px"
      padding="0.9rem 1.75rem"
      background={theme.card}
      borderBottom={"1px solid " + theme.line}
    >
      <Box>
        <Box fontWeight="700" fontSize="18px" color={theme.text}>
          {meta.title}
        </Box>
        <Box fontSize="13px" color={theme.muted} marginTop="2px">
          {meta.subtitle}
        </Box>
      </Box>
      <Flex
        align="center"
        gap="0.7rem"
        background={theme.brandSoft}
        padding="0.35rem 0.7rem 0.35rem 0.35rem"
        borderRadius="999px"
      >
        <Flex
          width="32px"
          height="32px"
          borderRadius="999px"
          background={theme.brand}
          color="white"
          align="center"
          justify="center"
          fontSize="13px"
          fontWeight="700"
        >
          {initial}
        </Flex>
        <Box
          display={{ base: "none", sm: "block" }}
          fontSize="13px"
          color={theme.text}
          maxWidth="220px"
          overflow="hidden"
          textOverflow="ellipsis"
          whiteSpace="nowrap"
        >
          {username}
        </Box>
      </Flex>
    </Flex>
  );
}
