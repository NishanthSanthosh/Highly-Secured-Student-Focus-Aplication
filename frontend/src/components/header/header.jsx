import { Box, Flex } from "@chakra-ui/react";
import { useLocation } from "react-router-dom";
import keycloak from "@/auth/keycloak";

const pageTitles = {
  "/": "Dashboard",
  "/taskmanager": "Task Manager",
  "/budgetmanager": "Budget Manager",
  "/jobtracker": "Job Tracker",
  "/coder": "Coding Editor",
  "/habittracker": "Habit Tracker",
  "/habitTracker": "Habit Tracker",
};

export default function Header() {
  const location = useLocation();
  let title = pageTitles[location.pathname];
  if (title === undefined) {
    title = "Student Focus";
  }

  let username = "";
  if (keycloak.tokenParsed !== undefined) {
    if (keycloak.tokenParsed !== null) {
      username = keycloak.tokenParsed.preferred_username;
    }
  }

  return (
    <Flex
      as="header"
      align="center"
      justify="space-between"
      height="64px"
      padding="0 1.5rem"
      background="white"
      borderBottom="1px solid #efe4dc"
    >
      <Box fontWeight="bold" fontSize="lg">
        {title}
      </Box>
      <Box fontSize="sm" color="gray.600">
        {username}
      </Box>
    </Flex>
  );
}
