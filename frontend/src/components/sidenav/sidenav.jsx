import { Box, Button, Flex, Separator } from "@chakra-ui/react";
import {
  FiHome,
  FiCheckSquare,
  FiDollarSign,
  FiBriefcase,
  FiCode,
  FiActivity,
  FiLogOut,
} from "react-icons/fi";
import { Link, useLocation } from "react-router-dom";
import keycloak from "@/auth/keycloak";

const brand = "#822b09";

const navItems = [
  { name: "Dashboard", path: "/", icon: FiHome },
  { name: "Task Manager", path: "/taskmanager", icon: FiCheckSquare },
  { name: "Budget Manager", path: "/budgetmanager", icon: FiDollarSign },
  { name: "Job Tracker", path: "/jobtracker", icon: FiBriefcase },
  { name: "Coding Editor", path: "/coder", icon: FiCode },
  { name: "Habit Tracker", path: "/habittracker", icon: FiActivity },
];

export default function SideNav() {
  const location = useLocation();

  return (
    <Box
      width={{ base: "72px", md: "220px" }}
      height="100vh"
      background="#fffaf7"
      borderRight="1px solid #efe4dc"
      padding="1rem 0.6rem"
      display="flex"
      flexDirection="column"
      position="sticky"
      top="0"
    >
      <Flex
        align="center"
        justify={{ base: "center", md: "flex-start" }}
        padding="0.4rem"
        marginBottom="0.5rem"
      >
        <Box
          fontWeight="bold"
          fontSize={{ base: "sm", md: "md" }}
          textAlign={{ base: "center", md: "left" }}
        >
          Student Focus
        </Box>
      </Flex>

      <Separator borderColor="#efe4dc" marginBottom="0.75rem" />

      <Flex direction="column" gap="0.3rem">
        {navItems.map((item) => {
          const Icon = item.icon;
          const isActive = location.pathname === item.path;
          let linkColor = "gray.800";
          let linkBackground = "transparent";
          let hoverBackground = "#f6efe9";
          if (isActive === true) {
            linkColor = "white";
            linkBackground = brand;
            hoverBackground = "#6f2408";
          }

          return (
            <Link
              key={item.path}
              to={item.path}
              style={{ textDecoration: "none" }}
            >
              <Flex
                align="center"
                justify={{ base: "center", md: "flex-start" }}
                gap="0.7rem"
                title={item.name}
                padding="0.7rem"
                borderRadius="8px"
                color={linkColor}
                background={linkBackground}
                _hover={{
                  background: hoverBackground,
                }}
              >
                <Icon size={20} />
                <Box display={{ base: "none", md: "block" }} fontSize="sm">
                  {item.name}
                </Box>
              </Flex>
            </Link>
          );
        })}
      </Flex>

      <Box marginTop="auto">
        <Separator borderColor="#efe4dc" marginBottom="0.75rem" />
        <Button
          width="100%"
          variant="ghost"
          color={brand}
          justifyContent={{ base: "center", md: "flex-start" }}
          padding="0.7rem"
          onClick={() =>
            keycloak.logout({ redirectUri: "http://localhost:5173/" })
          }
        >
          <FiLogOut size={20} />
          <Box
            display={{ base: "none", md: "block" }}
            marginLeft="0.7rem"
            fontSize="sm"
          >
            Logout
          </Box>
        </Button>
      </Box>
    </Box>
  );
}
