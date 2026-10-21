import { Box, Flex } from "@chakra-ui/react";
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
function App() {
  return (
    <BrowserRouter>
      <Flex>
        <SideNav />
        <Box flex="1" minWidth="0" background="#f7f3f0">
          <Header />
          <Box padding="1rem 1.25rem" minHeight="calc(100vh - 64px)">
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

export default App;
