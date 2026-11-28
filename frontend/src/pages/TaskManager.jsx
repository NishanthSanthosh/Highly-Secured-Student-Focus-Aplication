import { useEffect, useState } from "react";
import {
  Box,
  Button,
  Flex,
  Input,
  Select,
  createListCollection,
} from "@chakra-ui/react";
import { FiCalendar, FiPlus, FiTrash2 } from "react-icons/fi";
import { useAuth } from "react-oidc-context";
import { usernameFromUser } from "@/auth/cognito";
import { apiRequest, errorMessage } from "@/api/client";
import { peekCache, putCache } from "@/api/cache";
import { theme } from "@/theme";

const brand = theme.brand;
const brandSoft = theme.brandSoft;
const brandLine = theme.line;
const laneBg = "#ffedd5";
const POMODORO_SECONDS = 25 * 60;

const priorityColors = {
  high: { bg: "#fde8e8", text: "#b42318" },
  medium: { bg: "#ffedd5", text: "#c2410c" },
  low: { bg: "#f3f0ed", text: "#6b7280" },
};

const priorityOptions = createListCollection({
  items: [
    { label: "High", value: "high" },
    { label: "Medium", value: "medium" },
    { label: "Low", value: "low" },
  ],
});

const inlineInputStyle = {
  minWidth: 0,
  padding: "0.3rem 0.5rem",
  borderRadius: "8px",
  border: "1px solid " + brandLine,
  background: "white",
  fontSize: "14px",
  outline: "none",
};

const tabs = [
  { id: "backlog", label: "Inbox" },
  { id: "board", label: "Board" },
  { id: "previous", label: "Done" },
];

export default function TaskManager() {
  const auth = useAuth();
  const cacheKey = "tasks:" + usernameFromUser(auth.user);
  const cached = peekCache(cacheKey);

  const [tasks, setTasks] = useState(
    cached === undefined ? [] : cached.tasks,
  );
  const [savedIds, setSavedIds] = useState(
    cached === undefined || cached.savedIds === undefined
      ? {}
      : cached.savedIds,
  );
  const [ready, setReady] = useState(cached !== undefined);
  const [loadError, setLoadError] = useState("");
  const [selectedId, setSelectedId] = useState("");
  const [secondsLeft, setSecondsLeft] = useState(POMODORO_SECONDS);
  const [isRunning, setIsRunning] = useState(false);
  const [activeTab, setActiveTab] = useState("backlog");
  const [draggedId, setDraggedId] = useState("");
  const [dropColumn, setDropColumn] = useState("");
  const [editingId, setEditingId] = useState("");
  const [editingField, setEditingField] = useState("");
  const [editValue, setEditValue] = useState("");

  useEffect(() => {
    let cancelled = false;

    async function load() {
      try {
        const data = await apiRequest("/tasks", {}, "Could not load tasks");
        if (cancelled) {
          return;
        }

        const list = [];
        const ids = {};
        if (Array.isArray(data)) {
          for (let i = 0; i < data.length; i++) {
            const item = data[i];
            let id = "";
            if (item.id !== undefined && item.id !== null && item.id !== "") {
              id = String(item.id);
            } else {
              id = String(item.taskId);
            }

            let priority = "medium";
            if (
              item.priority !== undefined &&
              item.priority !== null &&
              item.priority !== ""
            ) {
              priority = item.priority;
            }

            let status = "todo";
            if (item.status === "done") {
              status = "done";
            } else if (
              item.status !== undefined &&
              item.status !== null &&
              item.status !== ""
            ) {
              status = item.status;
            }

            let sprint = "backlog";
            if (item.sprint === "next-week") {
              sprint = "board";
            } else if (
              item.sprint !== undefined &&
              item.sprint !== null &&
              item.sprint !== ""
            ) {
              sprint = item.sprint;
            }

            let minutes = 25;
            if (item.minutes !== undefined && item.minutes !== null) {
              minutes = item.minutes;
            }

            let pomodoros = 0;
            if (item.pomodoros !== undefined && item.pomodoros !== null) {
              pomodoros = item.pomodoros;
            }

            let weekStart = "";
            if (item.weekStart !== undefined && item.weekStart !== null) {
              weekStart = item.weekStart;
            }

            list.push({
              id: id,
              title: item.title,
              priority: priority,
              dueDate: item.dueDate,
              minutes: minutes,
              pomodoros: pomodoros,
              status: status,
              sprint: sprint,
              weekStart: weekStart,
            });
            ids[id] = true;
          }
        }

        setTasks(list);
        setSavedIds(ids);
        setReady(true);
      } catch (err) {
        if (cancelled === false) {
          setLoadError(errorMessage(err, "Could not load tasks"));
        }
      }
    }

    load();
    return function () {
      cancelled = true;
    };
  }, []);

  useEffect(() => {
    if (ready) {
      putCache(cacheKey, { tasks: tasks, savedIds: savedIds });
    }
  }, [tasks, savedIds, cacheKey, ready]);

  useEffect(() => {
    if (isRunning === false) {
      return;
    }
    const timerId = setInterval(function () {
      setSecondsLeft(function (value) {
        return value - 1;
      });
    }, 1000);
    return function () {
      clearInterval(timerId);
    };
  }, [isRunning]);

  useEffect(() => {
    if (secondsLeft > 0) {
      return;
    }
    if (isRunning === false) {
      return;
    }

    setIsRunning(false);
    setSecondsLeft(POMODORO_SECONDS);

    if (selectedId === "" || savedIds[selectedId] !== true) {
      return;
    }

    let currentTask = null;
    for (let i = 0; i < tasks.length; i++) {
      if (tasks[i].id === selectedId) {
        currentTask = tasks[i];
      }
    }
    if (currentTask === null) {
      return;
    }

    let pomodoros = 0;
    if (currentTask.pomodoros !== undefined && currentTask.pomodoros !== null) {
      pomodoros = currentTask.pomodoros;
    }
    saveFields(selectedId, { pomodoros: pomodoros + 1 });
  }, [secondsLeft, selectedId, isRunning]);

  async function saveTask(task, nextSavedIds) {
    const title = String(task.title === undefined ? "" : task.title).trim();
    if (title === "") {
      return nextSavedIds;
    }

    const body = {
      title: title,
      priority: task.priority,
      dueDate: task.dueDate,
      status: task.status,
      sprint: task.sprint,
      weekStart:
        task.weekStart === undefined || task.weekStart === null
          ? ""
          : task.weekStart,
      minutes:
        task.minutes === undefined || task.minutes === null ? 25 : task.minutes,
      pomodoros:
        task.pomodoros === undefined || task.pomodoros === null
          ? 0
          : task.pomodoros,
    };

    if (nextSavedIds[task.id] === true) {
      await apiRequest(
        "/tasks/" + encodeURIComponent(task.id),
        { method: "PATCH", body: JSON.stringify(body) },
        "Could not update task",
      );
      return nextSavedIds;
    }

    await apiRequest(
      "/tasks",
      {
        method: "POST",
        body: JSON.stringify(
          Object.assign({}, body, { taskId: task.id, title: title }),
        ),
      },
      "Could not create task",
    );
    const updated = Object.assign({}, nextSavedIds);
    updated[task.id] = true;
    return updated;
  }

  async function saveFields(taskId, fields) {
    let task = null;
    for (let i = 0; i < tasks.length; i++) {
      if (tasks[i].id === taskId) {
        task = tasks[i];
      }
    }
    if (task === null) {
      return;
    }

    const updatedTask = Object.assign({}, task, fields);
    const previousTasks = tasks;
    const previousSaved = savedIds;
    const nextTasks = [];
    for (let i = 0; i < tasks.length; i++) {
      if (tasks[i].id === taskId) {
        nextTasks.push(updatedTask);
      } else {
        nextTasks.push(tasks[i]);
      }
    }
    setTasks(nextTasks);

    try {
      const nextSaved = await saveTask(updatedTask, savedIds);
      setSavedIds(nextSaved);
      setLoadError("");
    } catch (err) {
      setTasks(previousTasks);
      setSavedIds(previousSaved);
      setLoadError(errorMessage(err, "Could not save task"));
    }
  }

  async function commitEdit(id, field, value) {
    if (id === "") {
      return;
    }

    if (field === "title") {
      const nextTitle = value.trim();
      if (nextTitle === "") {
        if (savedIds[id] !== true) {
          const remaining = [];
          for (let i = 0; i < tasks.length; i++) {
            if (tasks[i].id !== id) {
              remaining.push(tasks[i]);
            }
          }
          setTasks(remaining);
        }
        return;
      }
      await saveFields(id, { title: nextTitle });
      return;
    }

    if (field === "due" && value !== "") {
      await saveFields(id, { dueDate: value });
    }
  }

  function closeEdit() {
    setEditingId("");
    setEditingField("");
    setEditValue("");
  }

  function startEdit(task, field) {
    if (
      editingId !== "" &&
      (editingId !== task.id || editingField !== field)
    ) {
      commitEdit(editingId, editingField, editValue);
    }

    let value = task.dueDate;
    if (field === "title") {
      value = task.title === undefined || task.title === null ? "" : task.title;
    }

    setEditingId(task.id);
    setEditingField(field);
    setEditValue(value);
  }

  function saveEdit() {
    const id = editingId;
    const field = editingField;
    const value = editValue;
    closeEdit();
    commitEdit(id, field, value);
  }

  function cancelEdit() {
    const id = editingId;
    const field = editingField;
    const value = editValue;
    closeEdit();

    if (field === "title" && savedIds[id] !== true) {
      if (String(value === undefined ? "" : value).trim() === "") {
        const remaining = [];
        for (let i = 0; i < tasks.length; i++) {
          if (tasks[i].id !== id) {
            remaining.push(tasks[i]);
          }
        }
        setTasks(remaining);
      }
    }
  }

  function handleEditKeyDown(event) {
    if (event.key === "Enter") {
      event.preventDefault();
      saveEdit();
    }
    if (event.key === "Escape") {
      event.preventDefault();
      cancelEdit();
    }
  }

  function addTask() {
    const now = new Date();
    const month = String(now.getMonth() + 1).padStart(2, "0");
    const day = String(now.getDate()).padStart(2, "0");
    const today = now.getFullYear() + "-" + month + "-" + day;

    const task = {
      id: String(Date.now()),
      title: "",
      dueDate: today,
      minutes: 25,
      priority: "medium",
      pomodoros: 0,
      status: "todo",
      sprint: "backlog",
      weekStart: "",
    };

    setTasks([task].concat(tasks));
    setEditingId(task.id);
    setEditingField("title");
    setEditValue("");
  }

  async function deleteTask(taskId) {
    if (selectedId === taskId) {
      setIsRunning(false);
      setSecondsLeft(POMODORO_SECONDS);
      setSelectedId("");
    }

    const previousTasks = tasks;
    const previousSaved = savedIds;
    const remaining = [];
    for (let i = 0; i < tasks.length; i++) {
      if (tasks[i].id !== taskId) {
        remaining.push(tasks[i]);
      }
    }
    setTasks(remaining);

    if (savedIds[taskId] !== true) {
      return;
    }

    const nextSaved = Object.assign({}, savedIds);
    delete nextSaved[taskId];
    setSavedIds(nextSaved);

    try {
      await apiRequest(
        "/tasks/" + encodeURIComponent(taskId),
        { method: "DELETE" },
        "Could not delete task",
      );
      setLoadError("");
    } catch (err) {
      setTasks(previousTasks);
      setSavedIds(previousSaved);
      setLoadError(errorMessage(err, "Could not delete task"));
    }
  }

  function flushEdit() {
    if (editingId !== "") {
      const id = editingId;
      const field = editingField;
      const value = editValue;
      closeEdit();
      commitEdit(id, field, value);
    }
  }

  function addToBoard(taskId) {
    flushEdit();
    let currentTask = null;
    for (let i = 0; i < tasks.length; i++) {
      if (tasks[i].id === taskId) {
        currentTask = tasks[i];
      }
    }
    if (currentTask === null) {
      return;
    }

    let nextStatus = currentTask.status;
    if (currentTask.status === "done") {
      nextStatus = "todo";
    }
    if (
      nextStatus === undefined ||
      nextStatus === null ||
      nextStatus === ""
    ) {
      nextStatus = "todo";
    }

    saveFields(taskId, { sprint: "board", status: nextStatus });
  }

  function moveToColumn(taskId, status) {
    flushEdit();
    let currentTask = null;
    for (let i = 0; i < tasks.length; i++) {
      if (tasks[i].id === taskId) {
        currentTask = tasks[i];
      }
    }

    if (
      currentTask !== null &&
      currentTask.status === "doing" &&
      status !== "doing" &&
      selectedId === taskId
    ) {
      setIsRunning(false);
      setSecondsLeft(POMODORO_SECONDS);
      setSelectedId("");
    }

    saveFields(taskId, { status: status });
  }

  function todayString() {
    const now = new Date();
    const month = String(now.getMonth() + 1).padStart(2, "0");
    const day = String(now.getDate()).padStart(2, "0");
    return now.getFullYear() + "-" + month + "-" + day;
  }

  function dueLabel(dueDate) {
    const date = new Date(dueDate + "T00:00:00");
    if (Number.isNaN(date.getTime())) {
      return dueDate;
    }
    return date.toLocaleDateString(undefined, {
      month: "short",
      day: "numeric",
    });
  }

  function timerText(taskId) {
    const seconds = selectedId === taskId ? secondsLeft : POMODORO_SECONDS;
    const minutes = Math.floor(seconds / 60);
    const rest = seconds % 60;
    return (
      String(minutes).padStart(2, "0") + ":" + String(rest).padStart(2, "0")
    );
  }

  const openTasks = [];
  const previousTasks = [];
  const todoTasks = [];
  const doingTasks = [];
  const doneTasks = [];
  for (let i = 0; i < tasks.length; i++) {
    const task = tasks[i];
    if (task.status === "done") {
      previousTasks.push(task);
    } else {
      openTasks.push(task);
    }

    if (task.sprint === "board" || task.sprint === "next-week") {
      if (task.status === "doing") {
        doingTasks.push(task);
      } else if (task.status === "done") {
        doneTasks.push(task);
      } else {
        todoTasks.push(task);
      }
    }
  }

  const today = todayString();

  return (
    <Box background="transparent">
      <Flex
        gap="0.35rem"
        marginBottom="1.1rem"
        background={theme.card}
        border={"1px solid " + brandLine}
        borderRadius="12px"
        padding="0.3rem"
        width="fit-content"
      >
        {tabs.map(function (tab) {
          const isActive = activeTab === tab.id;
          return (
            <Button
              key={tab.id}
              variant="plain"
              padding="0.45rem 0.9rem"
              fontSize="13px"
              fontWeight={isActive ? "700" : "500"}
              color={isActive ? brand : theme.muted}
              background={isActive ? theme.brandSoft : "transparent"}
              borderRadius="9px"
              onClick={function () {
                setActiveTab(tab.id);
              }}
            >
              {tab.label}
            </Button>
          );
        })}
      </Flex>

      {loadError !== "" && (
        <Box color="#b42318" fontSize="sm" marginBottom="0.75rem">
          {loadError}
        </Box>
      )}

      {activeTab === "backlog" && (
        <Box
          width="100%"
          background={theme.card}
          border={"1px solid " + brandLine}
          borderRadius="16px"
          overflow="hidden"
        >
          <Flex
            justify="space-between"
            align="center"
            padding="0.9rem 1.1rem"
            borderBottom={"1px solid " + brandLine}
          >
            <Flex align="center" gap="0.55rem">
              <Box fontWeight="700" fontSize="15px" color={theme.text}>
                Inbox
              </Box>
              <Box
                fontSize="12px"
                fontWeight="600"
                color={theme.muted}
                background={theme.brandSoft}
                borderRadius="999px"
                padding="0.1rem 0.5rem"
              >
                {openTasks.length}
              </Box>
            </Flex>
            <Button
              size="sm"
              background={brand}
              color="white"
              borderRadius="10px"
              _hover={{ background: theme.brandHover }}
              onClick={addTask}
            >
              <FiPlus size={16} />
              Add task
            </Button>
          </Flex>

          {openTasks.length === 0 && (
            <Box
              padding="2.5rem 1.25rem"
              textAlign="center"
              color={theme.muted}
              fontSize="14px"
            >
              No open tasks. Add one to start the week.
            </Box>
          )}

          {openTasks.map(function (task) {
            const onBoard =
              task.sprint === "board" || task.sprint === "next-week";
            const priorityStyle =
              priorityColors[task.priority] || priorityColors.medium;
            const priorityValue = task.priority || "medium";
            const isLate = task.status !== "done" && task.dueDate < today;
            const editingTitle =
              editingId === task.id && editingField === "title";
            const editingDue = editingId === task.id && editingField === "due";

            return (
              <Box
                key={task.id}
                background="white"
                padding="0.85rem 1rem"
                borderBottom={"1px solid " + brandLine}
                _hover={{ background: "#fffaf5" }}
              >
                <Flex align="center" justify="space-between" gap="1rem">
                  {editingTitle ? (
                    <Input
                      style={Object.assign({}, inlineInputStyle, {
                        flex: 1,
                        width: "100%",
                        fontWeight: 600,
                        fontSize: "15px",
                      })}
                      value={editValue}
                      placeholder="Task name"
                      autoFocus
                      onFocus={function (event) {
                        event.target.select();
                      }}
                      onChange={function (event) {
                        setEditValue(event.target.value);
                      }}
                      onBlur={function () {
                        commitEdit(task.id, "title", editValue);
                        closeEdit();
                      }}
                      onKeyDown={handleEditKeyDown}
                    />
                  ) : (
                    <Box
                      flex="1"
                      minWidth="0"
                      fontSize="15px"
                      fontWeight="600"
                      color={theme.text}
                      lineHeight="1.3"
                      overflow="hidden"
                      textOverflow="ellipsis"
                      whiteSpace="nowrap"
                      cursor="text"
                      borderRadius="8px"
                      padding="0.15rem 0.3rem"
                      textDecoration={
                        task.status === "done" ? "line-through" : "none"
                      }
                      _hover={{ background: brandSoft }}
                      onClick={function () {
                        startEdit(task, "title");
                      }}
                    >
                      {task.title === undefined || task.title === ""
                        ? "Untitled task"
                        : task.title}
                    </Box>
                  )}

                  <Flex align="center" gap="0.55rem" flexShrink="0">
                    <Select.Root
                      collection={priorityOptions}
                      value={[priorityValue]}
                      onValueChange={function (details) {
                        const nextPriority = details.value[0];
                        if (nextPriority) {
                          saveFields(task.id, { priority: nextPriority });
                        }
                      }}
                      width="fit-content"
                      flexShrink="0"
                    >
                      <Select.HiddenSelect />
                      <Select.Control>
                        <Select.Trigger
                          fontSize="11px"
                          fontWeight="700"
                          background={priorityStyle.bg}
                          color={priorityStyle.text}
                          padding="0.22rem 0.6rem"
                          borderRadius="999px"
                          border="none"
                          minHeight="auto"
                          height="auto"
                          cursor="pointer"
                          boxShadow="none"
                        >
                          <Select.ValueText />
                        </Select.Trigger>
                        <Select.IndicatorGroup display="none" />
                      </Select.Control>
                      <Select.Positioner>
                        <Select.Content>
                          {priorityOptions.items.map(function (item) {
                            return (
                              <Select.Item item={item} key={item.value}>
                                <Select.ItemText>{item.label}</Select.ItemText>
                              </Select.Item>
                            );
                          })}
                        </Select.Content>
                      </Select.Positioner>
                    </Select.Root>

                    {editingDue ? (
                      <Input
                        type="date"
                        style={Object.assign({}, inlineInputStyle, {
                          width: "138px",
                        })}
                        value={editValue}
                        autoFocus
                        onChange={function (event) {
                          const value = event.target.value;
                          setEditValue(value);
                          commitEdit(task.id, "due", value);
                          closeEdit();
                        }}
                        onBlur={function () {
                          commitEdit(task.id, "due", editValue);
                          closeEdit();
                        }}
                        onKeyDown={handleEditKeyDown}
                      />
                    ) : (
                      <Flex
                        align="center"
                        gap="0.35rem"
                        fontSize="12px"
                        fontWeight="500"
                        color={isLate ? "#b42318" : theme.muted}
                        padding="0.22rem 0.55rem"
                        borderRadius="999px"
                        cursor="pointer"
                        _hover={{ background: brandSoft }}
                        onClick={function () {
                          startEdit(task, "due");
                        }}
                      >
                        <FiCalendar size={13} />
                        <Box>
                          {isLate ? "Overdue " : ""}
                          {dueLabel(task.dueDate)}
                        </Box>
                      </Flex>
                    )}

                    {task.status !== "done" && onBoard && (
                      <Box
                        flexShrink="0"
                        fontSize="11px"
                        fontWeight="600"
                        color={theme.brand}
                        background={theme.brandSoft}
                        borderRadius="999px"
                        padding="0.2rem 0.55rem"
                      >
                        On board
                      </Box>
                    )}

                    {task.status !== "done" && onBoard === false && (
                      <Button
                        size="xs"
                        flexShrink="0"
                        variant="outline"
                        borderColor={brandLine}
                        color={theme.text}
                        background="white"
                        _hover={{ background: brandSoft, borderColor: brand }}
                        onClick={function () {
                          addToBoard(task.id);
                        }}
                      >
                        Add to board
                      </Button>
                    )}

                    <Button
                      variant="plain"
                      flexShrink="0"
                      minWidth="auto"
                      height="auto"
                      padding="0.3rem"
                      color={theme.muted}
                      borderRadius="8px"
                      _hover={{ background: "#fde8e8", color: "#b42318" }}
                      onClick={function () {
                        deleteTask(task.id);
                      }}
                      aria-label="Delete task"
                    >
                      <FiTrash2 size={15} />
                    </Button>
                  </Flex>
                </Flex>
              </Box>
            );
          })}

          <Button
            variant="plain"
            width="100%"
            display="flex"
            alignItems="center"
            justifyContent="flex-start"
            gap="0.5rem"
            padding="0.85rem 1.1rem"
            color={theme.muted}
            fontSize="14px"
            fontWeight="500"
            borderRadius="0"
            _hover={{ background: theme.brandSoft, color: theme.brand }}
            onClick={addTask}
          >
            <FiPlus size={16} />
            Add task
          </Button>
        </Box>
      )}

      {activeTab === "board" && (
        <Flex gap="0.75rem" align="flex-start" overflowX="auto" width="100%">
          {[
            { id: "todo", label: "To do", items: todoTasks },
            { id: "doing", label: "In progress", items: doingTasks },
            { id: "done", label: "Done", items: doneTasks },
          ].map(function (column) {
            const isActive = dropColumn === column.id;
            return (
              <Flex
                key={column.id}
                direction="column"
                flex="1"
                minWidth="260px"
                minHeight="calc(100vh - 250px)"
                background={laneBg}
                borderRadius="16px"
                border={
                  isActive
                    ? "2px dashed " + brand
                    : "2px solid transparent"
                }
                onDragOver={function (event) {
                  event.preventDefault();
                  setDropColumn(column.id);
                }}
                onDragLeave={function (event) {
                  if (
                    event.currentTarget.contains(event.relatedTarget) === false
                  ) {
                    setDropColumn("");
                  }
                }}
                onDrop={function (event) {
                  event.preventDefault();
                  const taskId = event.dataTransfer.getData("text/plain");
                  if (taskId !== "") {
                    moveToColumn(taskId, column.id);
                  }
                  setDraggedId("");
                  setDropColumn("");
                }}
              >
                <Flex
                  align="center"
                  justify="space-between"
                  padding="0.7rem 0.75rem 0.5rem"
                >
                  <Box
                    fontSize="12px"
                    fontWeight="700"
                    letterSpacing="0.04em"
                    textTransform="uppercase"
                    color={theme.muted}
                  >
                    {column.label}
                  </Box>
                  <Box
                    minWidth="22px"
                    textAlign="center"
                    fontSize="11px"
                    fontWeight="700"
                    color={brand}
                    background="white"
                    borderRadius="999px"
                    padding="0.05rem 0.4rem"
                  >
                    {column.items.length}
                  </Box>
                </Flex>

                <Box padding="0 0.55rem 0.7rem" flex="1">
                  {column.items.length === 0 && (
                    <Box
                      border={"1px dashed " + brandLine}
                      borderRadius="12px"
                      padding="1.5rem 0.85rem"
                      textAlign="center"
                      fontSize="13px"
                      color={theme.muted}
                      background={isActive ? brandSoft : "transparent"}
                    >
                      Drag tasks here
                    </Box>
                  )}

                  {column.items.map(function (task) {
                    const isDragging = draggedId === task.id;
                    const isEditing = editingId === task.id;
                    const priorityStyle =
                      priorityColors[task.priority] || priorityColors.medium;
                    const priorityValue = task.priority || "medium";
                    const isLate =
                      task.status !== "done" && task.dueDate < today;
                    const editingTitle =
                      editingId === task.id && editingField === "title";
                    const editingDue =
                      editingId === task.id && editingField === "due";
                    const runningHere =
                      selectedId === task.id && isRunning === true;

                    return (
                      <Box
                        key={task.id}
                        draggable={isEditing === false}
                        onDragStart={function (event) {
                          event.dataTransfer.setData("text/plain", task.id);
                          event.dataTransfer.effectAllowed = "move";
                          setDraggedId(task.id);
                        }}
                        onDragEnd={function () {
                          setDraggedId("");
                          setDropColumn("");
                        }}
                        background="white"
                        borderRadius="12px"
                        padding="0.95rem 1rem 0.85rem"
                        minHeight="120px"
                        marginBottom="0.55rem"
                        cursor="grab"
                        opacity={isDragging ? 0.4 : 1}
                        border={"1px solid " + brandLine}
                        boxShadow="0 1px 2px rgba(31, 23, 20, 0.04)"
                        _hover={{ background: "white" }}
                      >
                        <Flex
                          align="flex-start"
                          justify="space-between"
                          gap="0.6rem"
                        >
                          {editingTitle ? (
                            <Input
                              style={Object.assign({}, inlineInputStyle, {
                                flex: 1,
                                width: "100%",
                                fontWeight: 600,
                                fontSize: "15px",
                              })}
                              value={editValue}
                              placeholder="Task name"
                              autoFocus
                              onFocus={function (event) {
                                event.target.select();
                              }}
                              onChange={function (event) {
                                setEditValue(event.target.value);
                              }}
                              onBlur={function () {
                                commitEdit(task.id, "title", editValue);
                                closeEdit();
                              }}
                              onKeyDown={handleEditKeyDown}
                              onMouseDown={function (event) {
                                event.stopPropagation();
                              }}
                            />
                          ) : (
                            <Box
                              flex="1"
                              minWidth="0"
                              fontSize="15px"
                              fontWeight="600"
                              color={theme.text}
                              lineHeight="1.45"
                              cursor="text"
                              borderRadius="8px"
                              padding="0.15rem 0.3rem"
                              textDecoration={
                                task.status === "done"
                                  ? "line-through"
                                  : "none"
                              }
                              _hover={{ background: brandSoft }}
                              onMouseDown={function (event) {
                                event.stopPropagation();
                              }}
                              onClick={function (event) {
                                event.stopPropagation();
                                startEdit(task, "title");
                              }}
                            >
                              {task.title === undefined || task.title === ""
                                ? "Untitled task"
                                : task.title}
                            </Box>
                          )}

                          <Button
                            variant="plain"
                            flexShrink="0"
                            minWidth="auto"
                            height="auto"
                            padding="0.25rem"
                            color={theme.muted}
                            borderRadius="8px"
                            _hover={{
                              background: "#fde8e8",
                              color: "#b42318",
                            }}
                            onMouseDown={function (event) {
                              event.stopPropagation();
                            }}
                            onClick={function () {
                              deleteTask(task.id);
                            }}
                            aria-label="Delete task"
                          >
                            <FiTrash2 size={15} />
                          </Button>
                        </Flex>

                        <Flex
                          wrap="wrap"
                          align="center"
                          gap="0.5rem"
                          marginTop="0.75rem"
                        >
                          <Select.Root
                            collection={priorityOptions}
                            value={[priorityValue]}
                            onValueChange={function (details) {
                              const nextPriority = details.value[0];
                              if (nextPriority) {
                                saveFields(task.id, {
                                  priority: nextPriority,
                                });
                              }
                            }}
                            width="fit-content"
                            flexShrink="0"
                          >
                            <Select.HiddenSelect />
                            <Select.Control>
                              <Select.Trigger
                                onMouseDown={function (event) {
                                  event.stopPropagation();
                                }}
                                fontSize="11px"
                                fontWeight="700"
                                background={priorityStyle.bg}
                                color={priorityStyle.text}
                                padding="0.22rem 0.6rem"
                                borderRadius="999px"
                                border="none"
                                minHeight="auto"
                                height="auto"
                                cursor="pointer"
                                boxShadow="none"
                              >
                                <Select.ValueText />
                              </Select.Trigger>
                              <Select.IndicatorGroup display="none" />
                            </Select.Control>
                            <Select.Positioner>
                              <Select.Content>
                                {priorityOptions.items.map(function (item) {
                                  return (
                                    <Select.Item
                                      item={item}
                                      key={item.value}
                                    >
                                      <Select.ItemText>
                                        {item.label}
                                      </Select.ItemText>
                                    </Select.Item>
                                  );
                                })}
                              </Select.Content>
                            </Select.Positioner>
                          </Select.Root>

                          {editingDue ? (
                            <Input
                              type="date"
                              style={Object.assign({}, inlineInputStyle, {
                                width: "138px",
                              })}
                              value={editValue}
                              autoFocus
                              onChange={function (event) {
                                const value = event.target.value;
                                setEditValue(value);
                                commitEdit(task.id, "due", value);
                                closeEdit();
                              }}
                              onBlur={function () {
                                commitEdit(task.id, "due", editValue);
                                closeEdit();
                              }}
                              onKeyDown={handleEditKeyDown}
                              onMouseDown={function (event) {
                                event.stopPropagation();
                              }}
                            />
                          ) : (
                            <Flex
                              align="center"
                              gap="0.35rem"
                              fontSize="12px"
                              fontWeight="500"
                              color={isLate ? "#b42318" : theme.muted}
                              padding="0.22rem 0.55rem"
                              borderRadius="999px"
                              cursor="pointer"
                              _hover={{ background: brandSoft }}
                              onMouseDown={function (event) {
                                event.stopPropagation();
                              }}
                              onClick={function (event) {
                                event.stopPropagation();
                                startEdit(task, "due");
                              }}
                            >
                              <FiCalendar size={13} />
                              <Box>
                                {isLate ? "Overdue " : ""}
                                {dueLabel(task.dueDate)}
                              </Box>
                            </Flex>
                          )}
                        </Flex>

                        {task.status === "doing" && (
                          <Flex
                            align="center"
                            justify="space-between"
                            gap="0.5rem"
                            marginTop="0.75rem"
                            paddingTop="0.65rem"
                            borderTop={"1px solid " + brandLine}
                            onMouseDown={function (event) {
                              event.stopPropagation();
                            }}
                          >
                            <Box
                              fontSize="xl"
                              fontWeight="800"
                              color={brand}
                              lineHeight="1"
                            >
                              {timerText(task.id)}
                            </Box>
                            <Flex align="center" gap="0.35rem">
                              <Button
                                size="xs"
                                background={brand}
                                color="white"
                                _hover={{ background: "#9a3412" }}
                                onClick={function (event) {
                                  event.stopPropagation();
                                  if (runningHere) {
                                    setIsRunning(false);
                                  } else {
                                    if (selectedId !== task.id) {
                                      setSelectedId(task.id);
                                      setSecondsLeft(POMODORO_SECONDS);
                                    }
                                    setIsRunning(true);
                                  }
                                }}
                              >
                                {runningHere ? "Pause" : "Start"}
                              </Button>
                              <Button
                                size="xs"
                                variant="outline"
                                borderColor={brandLine}
                                color="#6b7280"
                                onClick={function (event) {
                                  event.stopPropagation();
                                  setSelectedId(task.id);
                                  setIsRunning(false);
                                  setSecondsLeft(POMODORO_SECONDS);
                                }}
                              >
                                Reset
                              </Button>
                            </Flex>
                          </Flex>
                        )}
                      </Box>
                    );
                  })}
                </Box>
              </Flex>
            );
          })}
        </Flex>
      )}

      {activeTab === "previous" && (
        <Box width="100%">
          {previousTasks.length === 0 ? (
            <Box
              background={theme.card}
              border={"1px solid " + brandLine}
              borderRadius="16px"
              padding="1.5rem"
              fontSize="14px"
              color={theme.muted}
            >
              No completed tasks yet.
            </Box>
          ) : (
            <Box
              background={theme.card}
              border={"1px solid " + brandLine}
              borderRadius="16px"
              overflow="hidden"
            >
              <Box
                padding="0.9rem 1.1rem"
                borderBottom={"1px solid " + brandLine}
                fontWeight="700"
                fontSize="15px"
                color={theme.text}
              >
                Completed
              </Box>

              {previousTasks.map(function (task) {
                const priorityStyle =
                  priorityColors[task.priority] || priorityColors.medium;
                const priorityValue = task.priority || "medium";
                const editingTitle =
                  editingId === task.id && editingField === "title";
                const editingDue =
                  editingId === task.id && editingField === "due";

                return (
                  <Box
                    key={task.id}
                    background="white"
                    padding="0.85rem 1rem"
                    borderBottom={"1px solid " + brandLine}
                    _hover={{ background: "#fffaf5" }}
                  >
                    <Flex align="center" justify="space-between" gap="1rem">
                      {editingTitle ? (
                        <Input
                          style={Object.assign({}, inlineInputStyle, {
                            flex: 1,
                            width: "100%",
                            fontWeight: 600,
                            fontSize: "15px",
                          })}
                          value={editValue}
                          placeholder="Task name"
                          autoFocus
                          onChange={function (event) {
                            setEditValue(event.target.value);
                          }}
                          onBlur={function () {
                            commitEdit(task.id, "title", editValue);
                            closeEdit();
                          }}
                          onKeyDown={handleEditKeyDown}
                        />
                      ) : (
                        <Box
                          flex="1"
                          minWidth="0"
                          fontSize="15px"
                          fontWeight="600"
                          color={theme.text}
                          overflow="hidden"
                          textOverflow="ellipsis"
                          whiteSpace="nowrap"
                          cursor="text"
                          borderRadius="8px"
                          padding="0.15rem 0.3rem"
                          textDecoration="line-through"
                          _hover={{ background: brandSoft }}
                          onClick={function () {
                            startEdit(task, "title");
                          }}
                        >
                          {task.title === undefined || task.title === ""
                            ? "Untitled task"
                            : task.title}
                        </Box>
                      )}

                      <Flex align="center" gap="0.55rem" flexShrink="0">
                        <Select.Root
                          collection={priorityOptions}
                          value={[priorityValue]}
                          onValueChange={function (details) {
                            const nextPriority = details.value[0];
                            if (nextPriority) {
                              saveFields(task.id, { priority: nextPriority });
                            }
                          }}
                          width="fit-content"
                        >
                          <Select.HiddenSelect />
                          <Select.Control>
                            <Select.Trigger
                              fontSize="11px"
                              fontWeight="700"
                              background={priorityStyle.bg}
                              color={priorityStyle.text}
                              padding="0.22rem 0.6rem"
                              borderRadius="999px"
                              border="none"
                              minHeight="auto"
                              height="auto"
                              cursor="pointer"
                              boxShadow="none"
                            >
                              <Select.ValueText />
                            </Select.Trigger>
                            <Select.IndicatorGroup display="none" />
                          </Select.Control>
                          <Select.Positioner>
                            <Select.Content>
                              {priorityOptions.items.map(function (item) {
                                return (
                                  <Select.Item item={item} key={item.value}>
                                    <Select.ItemText>
                                      {item.label}
                                    </Select.ItemText>
                                  </Select.Item>
                                );
                              })}
                            </Select.Content>
                          </Select.Positioner>
                        </Select.Root>

                        {editingDue ? (
                          <Input
                            type="date"
                            style={Object.assign({}, inlineInputStyle, {
                              width: "138px",
                            })}
                            value={editValue}
                            autoFocus
                            onChange={function (event) {
                              const value = event.target.value;
                              setEditValue(value);
                              commitEdit(task.id, "due", value);
                              closeEdit();
                            }}
                            onKeyDown={handleEditKeyDown}
                          />
                        ) : (
                          <Flex
                            align="center"
                            gap="0.35rem"
                            fontSize="12px"
                            fontWeight="500"
                            color={theme.muted}
                            padding="0.22rem 0.55rem"
                            borderRadius="999px"
                            cursor="pointer"
                            _hover={{ background: brandSoft }}
                            onClick={function () {
                              startEdit(task, "due");
                            }}
                          >
                            <FiCalendar size={13} />
                            <Box>{dueLabel(task.dueDate)}</Box>
                          </Flex>
                        )}

                        <Button
                          variant="plain"
                          flexShrink="0"
                          minWidth="auto"
                          height="auto"
                          padding="0.3rem"
                          color={theme.muted}
                          borderRadius="8px"
                          _hover={{ background: "#fde8e8", color: "#b42318" }}
                          onClick={function () {
                            deleteTask(task.id);
                          }}
                          aria-label="Delete task"
                        >
                          <FiTrash2 size={15} />
                        </Button>
                      </Flex>
                    </Flex>
                  </Box>
                );
              })}
            </Box>
          )}
        </Box>
      )}
    </Box>
  );
}
