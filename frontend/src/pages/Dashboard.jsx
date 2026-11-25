import { Box, Flex, SimpleGrid } from "@chakra-ui/react";
import { Link } from "react-router-dom";
import { useAuth } from "react-oidc-context";
import {
  FiCheckSquare,
  FiDollarSign,
  FiBriefcase,
  FiCode,
  FiActivity,
  FiArrowRight,
} from "react-icons/fi";
import { usernameFromUser } from "@/auth/cognito";
import { firstNameFromUsername, theme } from "@/theme";

const modules = [
  {
    name: "Tasks",
    path: "/taskmanager",
    icon: FiCheckSquare,
    copy: "Sprints, priorities, and a Pomodoro timer backed by your signed-in account.",
  },
  {
    name: "Jobs",
    path: "/jobtracker",
    icon: FiBriefcase,
    copy: "Track roles from saved to interview so nothing slips during recruiting.",
  },
  {
    name: "Habits",
    path: "/habittracker",
    icon: FiActivity,
    copy: "Check off daily habits and watch streaks build through the semester.",
  },
  {
    name: "Budget",
    path: "/budgetmanager",
    icon: FiDollarSign,
    copy: "A simple place for tuition, rent, and weekly spend. Coming into view next.",
  },
  {
    name: "Editor",
    path: "/coder",
    icon: FiCode,
    copy: "Open a quiet coding surface when you need to think in one tab.",
  },
];

export default function Dashboard() {
  const auth = useAuth();
  const username = usernameFromUser(auth.user);
  const name = firstNameFromUsername(username);

  return (
    <Box width="100%">
      <Box
        background={theme.card}
        border={"1px solid " + theme.line}
        borderRadius="18px"
        padding={{ base: "1.4rem", md: "2rem" }}
        marginBottom="1.25rem"
      >
        <Box fontSize="13px" color={theme.brand} fontWeight="600">
          Student workspace
        </Box>
        <Box
          fontSize={{ base: "26px", md: "32px" }}
          fontWeight="700"
          color={theme.text}
          marginTop="0.35rem"
          lineHeight="1.2"
        >
          Welcome back, {name}
        </Box>
        <Box
          fontSize="15px"
          color={theme.muted}
          marginTop="0.6rem"
          maxWidth="560px"
          lineHeight="1.55"
        >
          One place for tasks, applications, and habits. Pick a tool to continue
          where you left off.
        </Box>
      </Box>

      <SimpleGrid columns={{ base: 1, md: 2, xl: 3 }} gap="1rem">
        {modules.map((item) => {
          const Icon = item.icon;
          return (
            <Link
              key={item.path}
              to={item.path}
              style={{ textDecoration: "none" }}
            >
              <Box
                background={theme.card}
                border={"1px solid " + theme.line}
                borderRadius="16px"
                padding="1.25rem 1.3rem"
                height="100%"
                transition="border-color 0.15s ease, box-shadow 0.15s ease"
                _hover={{
                  borderColor: "#fdba74",
                  boxShadow: "0 8px 24px rgba(194, 65, 12, 0.08)",
                }}
              >
                <Flex
                  width="40px"
                  height="40px"
                  borderRadius="12px"
                  background={theme.brandSoft}
                  color={theme.brand}
                  align="center"
                  justify="center"
                  marginBottom="0.9rem"
                >
                  <Icon size={18} />
                </Flex>
                <Flex align="center" justify="space-between" gap="0.5rem">
                  <Box fontWeight="700" fontSize="16px" color={theme.text}>
                    {item.name}
                  </Box>
                  <Box color={theme.muted}>
                    <FiArrowRight size={16} />
                  </Box>
                </Flex>
                <Box
                  fontSize="13px"
                  color={theme.muted}
                  marginTop="0.45rem"
                  lineHeight="1.5"
                >
                  {item.copy}
                </Box>
              </Box>
            </Link>
          );
        })}
      </SimpleGrid>
    </Box>
  );
}
