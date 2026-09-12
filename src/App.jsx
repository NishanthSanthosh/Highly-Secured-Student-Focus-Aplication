import { Flex } from "@chakra-ui/react";
import SideNav from "./components/sidenav/sidenav";
import "./App.css";
import { BrowserRouter, Routes, Route } from "react-router-dom";
import Dashboard from "./pages/Dashboard";
import TaskManager from "./pages/TaskManager";
import BudgetManager from "./pages/BudgetManager";
import JobTracker from "./pages/JobTracker";
import HabitTracker from "./pages/HabitTracker";
import Coder from "./pages/Coder";
import keycloak from "./auth/keycloak";
function App() {
  return (
    <BrowserRouter>
      <Flex>
        <SideNav />
        <Routes>
          <Route path="/" element={<Dashboard />} />
          <Route path="/taskmanager" element={<TaskManager />} />
          <Route path="/budgetmanager" element={<BudgetManager />} />
          <Route path="/jobtracker" element={<JobTracker />} />
          <Route path="/coder" element={<Coder />} />
          <Route path="/habitTracker" element={<HabitTracker />} />
        </Routes>
      </Flex>
    </BrowserRouter>
  );
}

export default App;
