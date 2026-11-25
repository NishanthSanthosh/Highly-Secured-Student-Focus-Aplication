import { Box, Button, Flex } from "@chakra-ui/react";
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
import { signOutOfCognito } from "@/auth/cognito";
import { theme } from "@/theme";

const navItems = [
  { name: "Home", path: "/", icon: FiHome },
  { name: "Tasks", path: "/taskmanager", icon: FiCheckSquare },
  { name: "Budget", path: "/budgetmanager", icon: FiDollarSign },
  { name: "Jobs", path: "/jobtracker", icon: FiBriefcase },
  { name: "Editor", path: "/coder", icon: FiCode },
  { name: "Habits", path: "/habittracker", icon: FiActivity },
];

export default function SideNav() {
  const location = useLocation();

  return (
    <Box
      width={{ base: "76px", md: "248px" }}
      height="100vh"
      background={theme.panel}
      borderRight={"1px solid " + theme.line}
      padding="1.1rem 0.75rem"
      display="flex"
      flexDirection="column"
      position="sticky"
      top="0"
    >
      <Flex
        align="center"
        gap="0.75rem"
        padding="0.35rem 0.45rem 1rem"
        justify={{ base: "center", md: "flex-start" }}
      >
        <Flex
          width="36px"
          height="36px"
          borderRadius="10px"
          background={theme.brand}
          color="white"
          align="center"
          justify="center"
          fontWeight="700"
          fontSize="13px"
          flexShrink="0"
        >
          SF
        </Flex>
        <Box display={{ base: "none", md: "block" }}>
          <Box fontWeight="700" fontSize="15px" color={theme.text}>
            Student Focus
          </Box>
          <Box fontSize="12px" color={theme.muted}>
            Workspace
          </Box>
        </Box>
      </Flex>

      <Flex direction="column" gap="0.2rem">
        {navItems.map((item) => {
          const Icon = item.icon;
          const isActive = location.pathname === item.path;
          let linkColor = theme.text;
          let linkBackground = "transparent";
          let hoverBackground = theme.brandSoft;
          if (isActive === true) {
            linkColor = theme.brand;
            linkBackground = theme.brandSoft;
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
                padding="0.65rem 0.75rem"
                borderRadius="10px"
                color={linkColor}
                background={linkBackground}
                fontWeight={isActive === true ? "600" : "500"}
                fontSize="14px"
                _hover={{
                  background: hoverBackground,
                }}
              >
                <Icon size={18} />
                <Box display={{ base: "none", md: "block" }}>{item.name}</Box>
              </Flex>
            </Link>
          );
        })}
      </Flex>

      <Box marginTop="auto" paddingTop="0.75rem">
        <Button
          width="100%"
          variant="ghost"
          color={theme.muted}
          justifyContent={{ base: "center", md: "flex-start" }}
          padding="0.65rem 0.75rem"
          borderRadius="10px"
          type="button"
          onClick={signOutOfCognito}
          _hover={{ background: theme.brandSoft, color: theme.brand }}
        >
          <FiLogOut size={18} />
          <Box
            display={{ base: "none", md: "block" }}
            marginLeft="0.7rem"
            fontSize="14px"
          >
            Sign out
          </Box>
        </Button>
      </Box>
    </Box>
  );
}
