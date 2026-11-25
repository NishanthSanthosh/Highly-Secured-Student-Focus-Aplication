import { useEffect } from "react";
import { Box, Flex, Spinner } from "@chakra-ui/react";
import { useAuth } from "react-oidc-context";
import SideNav from "./components/sidenav/sidenav";
import Header from "./components/header/header";
import "./App.css";
import { BrowserRouter, Routes, Route } from "react-router-dom";
import Dashboard from "./pages/Dashboard";
import TaskManager from "./pages/TaskManager";
import BudgetManager from "./pages/BudgetManager";
import JobTracker from "./pages/JobTracker";
import HabitTracker from "./pages/HabitTracker";
import Coder from "./pages/Coder";
import {
  accessTokenFromUser,
  isLogoutInProgress,
  rememberAccessToken,
} from "./auth/cognito";
import { theme } from "./theme";

function LoadingScreen() {
  return (
    <Flex
      minHeight="100vh"
      align="center"
      justify="center"
      background={theme.page}
    >
      <Spinner size="xl" color={theme.brand} borderWidth="3px" />
    </Flex>
  );
}

function AppShell() {
  return (
    <BrowserRouter>
      <Flex>
        <SideNav />
        <Box flex="1" minWidth="0" background={theme.page}>
          <Header />
          <Box padding="1.35rem 1.6rem" minHeight="calc(100vh - 76px)">
            <Routes>
              <Route path="/" element={<Dashboard />} />
              <Route path="/taskmanager" element={<TaskManager />} />
              <Route path="/budgetmanager" element={<BudgetManager />} />
              <Route path="/jobtracker" element={<JobTracker />} />
              <Route path="/coder" element={<Coder />} />
              <Route path="/habittracker" element={<HabitTracker />} />
              <Route path="/habitTracker" element={<HabitTracker />} />
            </Routes>
          </Box>
        </Box>
      </Flex>
    </BrowserRouter>
  );
}

function App() {
  const auth = useAuth();
  const isLoading = auth.isLoading;
  const isAuthenticated = auth.isAuthenticated;
  const authError = auth.error;
  const startLogin = auth.signinRedirect;

  useEffect(() => {
    if (isLoading === true) {
      return;
    }
    if (authError !== undefined) {
      if (authError !== null) {
        return;
      }
    }
    if (isLogoutInProgress() === true) {
      return;
    }
    if (isAuthenticated === false) {
      startLogin();
    }
  }, [isLoading, isAuthenticated, authError, startLogin]);

  if (isLoading === true) {
    return <LoadingScreen />;
  }

  if (authError !== undefined) {
    if (authError !== null) {
      return (
        <Box padding="2rem">Encountering error... {authError.message}</Box>
      );
    }
  }

  if (isAuthenticated === false) {
    return <LoadingScreen />;
  }

  rememberAccessToken(accessTokenFromUser(auth.user));
  return <AppShell />;
}

export default App;
