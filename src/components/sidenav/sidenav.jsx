import { Box, Button, Flex, Separator } from "@chakra-ui/react";
import {
  FiHome,
  FiCheckSquare,
  FiDollarSign,
  FiBriefcase,
  FiCode,
  FiActivity,
} from "react-icons/fi";
import { Link } from "react-router-dom";
import { FiLogOut } from "react-icons/fi";
import keycloak from "@/auth/keycloak";
const navItems = [
  { name: "Dashboard", path: "/", icon: FiHome },
  { name: "Task Manager", path: "/taskmanager", icon: FiCheckSquare },
  { name: "Budget Manager", path: "/budgetmanager", icon: FiDollarSign },
  { name: "Job Tracker", path: "/jobtracker", icon: FiBriefcase },
  { name: "Coding Editor", path: "/coder", icon: FiCode },
  { name: "Habit Tracker", path: "/habittracker", icon: FiActivity },
];
export default function SideNav() {
  return (
    <Box
      width="250px"
      height="100vh"
      background="orange.700"
      padding="1.5rem 1rem"
      display="flex"
      flexDirection="column"
    >
      <Box
        color="white"
        fontSize="2xl"
        fontWeight="bold"
        padding="0.5rem"
        marginBottom="1rem"
      >
        Logo
      </Box>

      <Separator borderColor="orange.400" marginBottom="1.5rem" />

      <Flex direction="column" gap="0.5rem">
        {navItems.map((item) => {
          const Icon = item.icon;

          return (
            <Link key={item.path} to={item.path}>
              <Flex
                align="center"
                gap="0.75rem"
                color="white"
                padding="0.75rem 1rem"
                borderRadius="md"
                _hover={{
                  background: "orange.600",
                }}
              >
                <Icon size={20} />
                <Box>{item.name}</Box>
              </Flex>
            </Link>
          );
        })}
      </Flex>

      <Box marginTop="auto">
        <Separator borderColor="orange.400" marginBottom="1rem" />

        <Button
          width="100%"
          variant="ghost"
          color="white"
          justifyContent="flex-start"
          padding="0.75rem 1rem"
          borderRadius="md"
          _hover={{
            background: "orange.600",
          }}
          onClick={() =>
            keycloak.logout({
              redirectUri: "http://localhost:5173/",
            })
          }
        >
          <FiLogOut size={20} />
          <Box marginLeft="0.75rem">Logout</Box>
        </Button>
      </Box>
    </Box>
  );
}
