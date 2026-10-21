import { useEffect, useRef, useState } from "react";
import {
  Box,
  Button,
  Flex,
  Input,
  Select,
  createListCollection,
} from "@chakra-ui/react";
import { FiEdit2 } from "react-icons/fi";
import keycloak from "@/auth/keycloak";

const brand = "#822b09";
const brandSoft = "#f6efe9";
const brandLine = "#efe4dc";
const pageBg = "#f7f3f0";
const laneBg = "#eee6df";
const POMODORO_SECONDS = 25 * 60;
const TASKS_API = "https://ussmy5vbjh.execute-api.us-east-1.amazonaws.com";

const priorityColors = {
  high: { bg: "#fde8e8", text: "#b42318" },
  medium: { bg: "#f6efe9", text: "#822b09" },
  low: { bg: "#f3f0ed", text: "#6b7280" },
};

const priorityOptions = createListCollection({
  items: [
    { label: "High", value: "high" },
    { label: "Medium", value: "medium" },
    { label: "Low", value: "low" },
  ],
});

function textOrBlank(value) {
  if (value === undefined) {
    return "";
  }
  if (value === null) {
    return "";
  }
  return value;
}

function numberOr(value, fallback) {
  if (value === undefined) {
    return fallback;
  }
  if (value === null) {
    return fallback;
  }
  return value;
}

function messageOr(message, fallback) {
  if (message === undefined) {
    return fallback;
  }
  if (message === null) {
    return fallback;
  }
  if (message === "") {
    return fallback;
  }
  return message;
}

function todayString() {
  const now = new Date();
  const month = String(now.getMonth() + 1).padStart(2, "0");
  const day = String(now.getDate()).padStart(2, "0");
  return `${now.getFullYear()}-${month}-${day}`;
}

function isOnBoard(task) {
  if (task.sprint === "board") {
    return true;
  }
  if (task.sprint === "next-week") {
    return true;
  }
  return false;
}

function isTaskDone(task) {
  if (task.status === "done") {
    return true;
  }
  return false;
}

function taskIdFromApi(task) {
  if (task.id === undefined) {
    return String(task.taskId);
  }
  if (task.id === null) {
    return String(task.taskId);
  }
  if (task.id === "") {
    return String(task.taskId);
  }
  return String(task.id);
}

function taskPriority(task) {
  if (task.priority === undefined) {
    return "medium";
  }
  if (task.priority === null) {
    return "medium";
  }
  if (task.priority === "") {
    return "medium";
  }
  return task.priority;
}

function taskStatus(task) {
  if (task.status === "done") {
    return "done";
  }
  if (task.status === undefined) {
    return "todo";
  }
  if (task.status === null) {
    return "todo";
  }
  if (task.status === "") {
    return "todo";
  }
  return task.status;
}

function taskSprint(task) {
  if (task.sprint === "next-week") {
    return "board";
  }
  if (task.sprint === undefined) {
    return "backlog";
  }
  if (task.sprint === null) {
    return "backlog";
  }
  if (task.sprint === "") {
    return "backlog";
  }
  return task.sprint;
}

function formatTime(totalSeconds) {
  const minutes = Math.floor(totalSeconds / 60);
  const seconds = totalSeconds % 60;
  return `${String(minutes).padStart(2, "0")}:${String(seconds).padStart(2, "0")}`;
}

function taskFromApi(task) {
  return {
    id: taskIdFromApi(task),
    title: task.title,
    priority: taskPriority(task),
    dueDate: task.dueDate,
    minutes: numberOr(task.minutes, 25),
    pomodoros: numberOr(task.pomodoros, 0),
    status: taskStatus(task),
    sprint: taskSprint(task),
    weekStart: textOrBlank(task.weekStart),
  };
}

async function authHeaders() {
  await keycloak.updateToken(30);
  return {
    Authorization: "Bearer " + keycloak.token,
    "Content-Type": "application/json",
  };
}

async function apiGetTasks() {
  const response = await fetch(`${TASKS_API}/tasks`, {
    headers: await authHeaders(),
  });
  const data = await response.json();
  if (response.ok === false) {
    throw new Error(messageOr(data.message, "Could not load tasks"));
  }
  if (Array.isArray(data) === false) {
    return [];
  }
  const tasks = [];
  for (const task of data) {
    tasks.push(taskFromApi(task));
  }
  return tasks;
}

function taskBody(task) {
  return {
    taskId: task.id,
    title: task.title,
    priority: task.priority,
    dueDate: task.dueDate,
    status: task.status,
    sprint: task.sprint,
    weekStart: textOrBlank(task.weekStart),
    minutes: numberOr(task.minutes, 25),
    pomodoros: numberOr(task.pomodoros, 0),
  };
}

function taskUpdateBody(task) {
  return {
    title: task.title,
    priority: task.priority,
    dueDate: task.dueDate,
    status: task.status,
    sprint: task.sprint,
    weekStart: textOrBlank(task.weekStart),
    minutes: numberOr(task.minutes, 25),
    pomodoros: numberOr(task.pomodoros, 0),
  };
}

async function apiCreateTask(task) {
  const response = await fetch(`${TASKS_API}/tasks`, {
    method: "POST",
    headers: await authHeaders(),
    body: JSON.stringify(taskBody(task)),
  });
  const data = await response.json();
  if (response.ok === false) {
    throw new Error(messageOr(data.message, "Could not create task"));
  }
  let createdId = data.taskId;
  if (createdId === undefined) {
    createdId = task.id;
  }
  if (createdId === null) {
    createdId = task.id;
  }
  return taskFromApi({
    ...task,
    ...data,
    id: String(createdId),
  });
}

async function apiPatchTask(taskId, fields) {
  const response = await fetch(`${TASKS_API}/tasks/${taskId}`, {
    method: "PATCH",
    headers: await authHeaders(),
    body: JSON.stringify(fields),
  });
  const data = await response.json();
  if (response.ok === false) {
    throw new Error(messageOr(data.message, "Could not update task"));
  }
  return data;
}

async function apiDeleteTask(taskId) {
  const response = await fetch(`${TASKS_API}/tasks/${taskId}`, {
    method: "DELETE",
    headers: await authHeaders(),
  });
  if (response.ok === false) {
    let data;
    try {
      data = await response.json();
    } catch {
      throw new Error("Could not delete task");
    }
    throw new Error(messageOr(data.message, "Could not delete task"));
  }
}

const inlineInputStyle = {
  minWidth: 0,
  padding: "0.2rem 0.4rem",
  borderRadius: "6px",
  border: `1px solid ${brand}`,
  background: "white",
  fontSize: "13px",
  outline: "none",
};

function formatDueLabel(dueDate) {
  const date = new Date(`${dueDate}T00:00:00`);
  if (Number.isNaN(date.getTime())) {
    return dueDate;
  }
  return date.toLocaleDateString(undefined, { month: "short", day: "numeric" });
}

function titleFontSize(isBoard) {
  if (isBoard === true) {
    return "15px";
  }
  return "13px";
}

function titleBoxFontSize(isBoard) {
  if (isBoard === true) {
    return "15px";
  }
  return "sm";
}

function titleLineHeight(isBoard) {
  if (isBoard === true) {
    return "1.45";
  }
  return "1.3";
}

function titleOverflow(isBoard) {
  if (isBoard === true) {
    return "visible";
  }
  return "hidden";
}

function titleTextOverflow(isBoard) {
  if (isBoard === true) {
    return "clip";
  }
  return "ellipsis";
}

function titleWhiteSpace(isBoard) {
  if (isBoard === true) {
    return "normal";
  }
  return "nowrap";
}

function titleDecoration(task) {
  if (isTaskDone(task) === true) {
    return "line-through";
  }
  return "none";
}

function titleDisplay(title) {
  if (title === undefined) {
    return (
      <Box as="span" color="#9ca3af" fontWeight="500">
        Task name
      </Box>
    );
  }
  if (title === "") {
    return (
      <Box as="span" color="#9ca3af" fontWeight="500">
        Task name
      </Box>
    );
  }
  return title;
}

function priorityStyleFor(priority) {
  const style = priorityColors[priority];
  if (style === undefined) {
    return priorityColors.medium;
  }
  return style;
}

function dueColor(isLate) {
  if (isLate === true) {
    return "#b42318";
  }
  return "#6b7280";
}

function duePrefix(isLate) {
  if (isLate === true) {
    return "Overdue ";
  }
  return "Due ";
}

function timerSeconds(isSelected, secondsLeft) {
  if (isSelected === true) {
    return secondsLeft;
  }
  return POMODORO_SECONDS;
}

function timerLabel(runningHere) {
  if (runningHere === true) {
    return "Pause";
  }
  return "Start";
}

function cardRadius(isBoard) {
  if (isBoard === true) {
    return "8px";
  }
  return "4px";
}

function cardPadding(isBoard) {
  if (isBoard === true) {
    return "0.9rem 0.95rem 0.8rem";
  }
  return "0.55rem 0.75rem";
}

function cardMinHeight(isBoard) {
  if (isBoard === true) {
    return "118px";
  }
  return "auto";
}

function cardMargin(isBoard) {
  if (isBoard === true) {
    return "0.65rem";
  }
  return "0.5rem";
}

function cardCursor(canDrag) {
  if (canDrag === true) {
    return "grab";
  }
  return "default";
}

function cardOpacity(isDragging) {
  if (isDragging === true) {
    return 0.4;
  }
  return 1;
}

function dropBorder(isActive) {
  if (isActive === true) {
    return `2px dashed ${brand}`;
  }
  return "2px solid transparent";
}

function dropEmptyBackground(isActive) {
  if (isActive === true) {
    return brandSoft;
  }
  return "transparent";
}

function tabWeight(isActive) {
  if (isActive === true) {
    return "700";
  }
  return "500";
}

function tabColor(isActive) {
  if (isActive === true) {
    return brand;
  }
  return "#6b7280";
}

function tabBorder(isActive) {
  if (isActive === true) {
    return `2px solid ${brand}`;
  }
  return "2px solid transparent";
}

export default function TaskManager() {
  const [tasks, setTasks] = useState([]);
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
  const editDraftRef = useRef({ id: "", field: "", value: "" });
  const phaseEndedRef = useRef(false);
  const tasksRef = useRef([]);
  const unsavedIdsRef = useRef(new Set());
  const savedIdsRef = useRef(new Set());
  const saveChainRef = useRef(Promise.resolve());

  function applyTasks(nextList) {
    tasksRef.current = nextList;
    setTasks(nextList);
  }

  useEffect(() => {
    let cancelled = false;
    apiGetTasks()
      .then((list) => {
        if (cancelled === false) {
          savedIdsRef.current = new Set(list.map((task) => task.id));
          unsavedIdsRef.current = new Set();
          applyTasks(list);
        }
      })
      .catch((err) => {
        if (cancelled === false) {
          setLoadError(messageOr(err.message, "Could not load tasks"));
        }
      });
    return () => {
      cancelled = true;
    };
  }, []);

  useEffect(() => {
    if (isRunning === false) {
      return;
    }

    const timerId = setInterval(() => {
      setSecondsLeft((value) => value - 1);
    }, 1000);

    return () => clearInterval(timerId);
  }, [isRunning]);

  useEffect(() => {
    if (secondsLeft > 0) {
      phaseEndedRef.current = false;
      return;
    }

    if (isRunning === false) {
      return;
    }
    if (phaseEndedRef.current === true) {
      return;
    }

    phaseEndedRef.current = true;

    if (selectedId !== "") {
      if (savedIdsRef.current.has(selectedId) === true) {
        let currentTask = null;
        for (const task of tasksRef.current) {
          if (task.id === selectedId) {
            currentTask = task;
          }
        }
        let pomodoros = 0;
        if (currentTask !== null) {
          pomodoros = numberOr(currentTask.pomodoros, 0);
        }
        persistTask(selectedId, { pomodoros: pomodoros + 1 });
      }
    }

    setIsRunning(false);
    setSecondsLeft(POMODORO_SECONDS);
  }, [secondsLeft, selectedId, isRunning]);

  function persistTask(taskId, fields) {
    const nextTasks = [];
    for (const task of tasksRef.current) {
      if (task.id === taskId) {
        nextTasks.push({ ...task, ...fields });
      } else {
        nextTasks.push(task);
      }
    }
    applyTasks(nextTasks);

    saveChainRef.current = saveChainRef.current
      .then(async () => {
        let task = null;
        for (const item of tasksRef.current) {
          if (item.id === taskId) {
            task = item;
          }
        }
        if (task === null) {
          return;
        }

        const title = String(textOrBlank(task.title)).trim();
        if (title === "") {
          return;
        }

        task = { ...task, title };
        let id = task.id;

        if (savedIdsRef.current.has(id) === false) {
          const created = await apiCreateTask(task);
          id = created.id;
          unsavedIdsRef.current.delete(taskId);
          savedIdsRef.current.add(taskId);
          savedIdsRef.current.add(id);
          if (id !== taskId) {
            const renamed = [];
            for (const item of tasksRef.current) {
              if (item.id === taskId) {
                renamed.push({ ...item, id });
              } else {
                renamed.push(item);
              }
            }
            applyTasks(renamed);
          }
        }

        let latest = task;
        for (const item of tasksRef.current) {
          if (item.id === id) {
            latest = item;
          }
        }
        await apiPatchTask(id, taskUpdateBody(latest));
      })
      .catch((err) => {
        savedIdsRef.current.delete(taskId);
        setLoadError(messageOr(err.message, "Could not save task"));
      });
  }

  function fieldValue(task, field) {
    if (field === "title") {
      return task.title;
    }
    return task.dueDate;
  }

  function commitEdit(id, field, value) {
    if (id === "") {
      return;
    }

    if (field === "title") {
      const nextTitle = value.trim();
      if (nextTitle === "") {
        if (unsavedIdsRef.current.has(id) === true) {
          unsavedIdsRef.current.delete(id);
          const remaining = [];
          for (const task of tasksRef.current) {
            if (task.id === id) {
              continue;
            }
            remaining.push(task);
          }
          applyTasks(remaining);
        }
        return;
      }
      persistTask(id, { title: nextTitle });
      return;
    }

    if (field === "due") {
      if (value !== "") {
        persistTask(id, { dueDate: value });
      }
    }
  }

  function closeEdit() {
    editDraftRef.current = { id: "", field: "", value: "" };
    setEditingId("");
    setEditingField("");
    setEditValue("");
  }

  function startEdit(task, field) {
    const previous = editDraftRef.current;
    if (previous.id !== "") {
      let sameCell = false;
      if (previous.id === task.id) {
        if (previous.field === field) {
          sameCell = true;
        }
      }
      if (sameCell === false) {
        commitEdit(previous.id, previous.field, previous.value);
      }
    }

    const value = fieldValue(task, field);
    editDraftRef.current = { id: task.id, field, value };
    setEditingId(task.id);
    setEditingField(field);
    setEditValue(value);
  }

  function saveEdit() {
    const draft = editDraftRef.current;
    commitEdit(draft.id, draft.field, draft.value);
    closeEdit();
  }

  function cancelEdit() {
    const draft = editDraftRef.current;
    closeEdit();
    const blankTitle = String(textOrBlank(draft.value)).trim() === "";
    if (draft.field === "title") {
      if (unsavedIdsRef.current.has(draft.id) === true) {
        if (blankTitle === true) {
          unsavedIdsRef.current.delete(draft.id);
          const remaining = [];
          for (const task of tasksRef.current) {
            if (task.id === draft.id) {
              continue;
            }
            remaining.push(task);
          }
          applyTasks(remaining);
        }
      }
    }
  }

  function handleEditChange(value) {
    editDraftRef.current = { ...editDraftRef.current, value };
    setEditValue(value);
  }

  function handleFieldBlur(id, field) {
    const draft = editDraftRef.current;
    if (draft.id === id) {
      if (draft.field === field) {
        commitEdit(id, field, draft.value);
        closeEdit();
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
    const task = {
      id: String(Date.now()),
      title: "",
      dueDate: todayString(),
      minutes: 25,
      priority: "medium",
      pomodoros: 0,
      status: "todo",
      sprint: "backlog",
      weekStart: "",
    };

    unsavedIdsRef.current.add(task.id);
    applyTasks([task, ...tasksRef.current]);
    startEdit(task, "title");
  }

  function deleteTask(taskId) {
    if (selectedId === taskId) {
      resetTimer();
      setSelectedId("");
    }

    const wasUnsaved = unsavedIdsRef.current.has(taskId);
    unsavedIdsRef.current.delete(taskId);
    savedIdsRef.current.delete(taskId);
    const remaining = [];
    for (const task of tasksRef.current) {
      if (task.id === taskId) {
        continue;
      }
      remaining.push(task);
    }
    applyTasks(remaining);

    if (wasUnsaved === false) {
      apiDeleteTask(taskId).catch((err) => {
        setLoadError(messageOr(err.message, "Could not delete task"));
      });
    }
  }

  function flushEdit() {
    const draft = editDraftRef.current;
    if (draft.id !== "") {
      commitEdit(draft.id, draft.field, draft.value);
      closeEdit();
    }
  }

  function addToBoard(taskId) {
    flushEdit();
    const currentTask = tasksRef.current.find((task) => task.id === taskId);
    if (currentTask === undefined) {
      return;
    }

    let nextStatus = currentTask.status;
    if (currentTask.status === "done") {
      nextStatus = "todo";
    }
    if (nextStatus === undefined) {
      nextStatus = "todo";
    }
    if (nextStatus === null) {
      nextStatus = "todo";
    }
    if (nextStatus === "") {
      nextStatus = "todo";
    }

    persistTask(taskId, {
      sprint: "board",
      status: nextStatus,
    });
  }

  function moveToColumn(taskId, status) {
    flushEdit();
    const currentTask = tasksRef.current.find((task) => task.id === taskId);
    let leavingDoing = false;
    if (currentTask !== undefined) {
      if (getColumn(currentTask) === "doing") {
        if (status !== "doing") {
          leavingDoing = true;
        }
      }
    }

    persistTask(taskId, { status });

    if (leavingDoing === true) {
      if (selectedId === taskId) {
        resetTimer();
        setSelectedId("");
      }
    }
  }

  function getColumn(task) {
    if (task.status === "doing") {
      return "doing";
    }
    if (task.status === "done") {
      return "done";
    }
    return "todo";
  }

  function resetTimer() {
    setIsRunning(false);
    setSecondsLeft(POMODORO_SECONDS);
  }

  function startCardTimer(taskId) {
    if (selectedId !== taskId) {
      setSelectedId(taskId);
      setSecondsLeft(POMODORO_SECONDS);
    }
    setIsRunning(true);
  }

  function pauseCardTimer() {
    setIsRunning(false);
  }

  function resetCardTimer(taskId) {
    setSelectedId(taskId);
    resetTimer();
  }

  const boardTasks = [];
  const openTasks = [];
  const previousTasks = [];
  for (const task of tasks) {
    if (isOnBoard(task) === true) {
      boardTasks.push(task);
    }
    if (isTaskDone(task) === true) {
      previousTasks.push(task);
    } else {
      openTasks.push(task);
    }
  }
  const todoTasks = [];
  const doingTasks = [];
  const doneTasks = [];
  for (const task of boardTasks) {
    const column = getColumn(task);
    if (column === "todo") {
      todoTasks.push(task);
    }
    if (column === "doing") {
      doingTasks.push(task);
    }
    if (column === "done") {
      doneTasks.push(task);
    }
  }

  const tabs = [
    { id: "backlog", label: "List of tasks" },
    { id: "board", label: "Task Board" },
    { id: "previous", label: "History" },
  ];

  function renderTitleField(task, isBoard) {
    if (editingId === task.id) {
      if (editingField === "title") {
        return (
          <Input
            style={{
              ...inlineInputStyle,
              flex: 1,
              width: "100%",
              fontWeight: 600,
              fontSize: titleFontSize(isBoard),
            }}
            value={editValue}
            placeholder="Task name"
            autoFocus
            onFocus={(event) => event.target.select()}
            onChange={(event) => handleEditChange(event.target.value)}
            onBlur={() => handleFieldBlur(task.id, "title")}
            onKeyDown={handleEditKeyDown}
            onMouseDown={(event) => event.stopPropagation()}
            onClick={(event) => event.stopPropagation()}
          />
        );
      }
    }

    return (
      <Box
        flex="1"
        minWidth="0"
        fontSize={titleBoxFontSize(isBoard)}
        fontWeight="600"
        color="#1f2937"
        lineHeight={titleLineHeight(isBoard)}
        overflow={titleOverflow(isBoard)}
        textOverflow={titleTextOverflow(isBoard)}
        whiteSpace={titleWhiteSpace(isBoard)}
        cursor="text"
        borderRadius="6px"
        padding="0.15rem 0.25rem"
        title="Click to rename"
        textDecoration={titleDecoration(task)}
        _hover={{ background: brandSoft }}
        onMouseDown={(event) => event.stopPropagation()}
        onClick={(event) => {
          event.stopPropagation();
          startEdit(task, "title");
        }}
      >
        {titleDisplay(task.title)}
      </Box>
    );
  }

  function renderPriorityField(task) {
    const priorityStyle = priorityStyleFor(task.priority);

    return (
      <Select.Root
        collection={priorityOptions}
        value={[taskPriority(task)]}
        onValueChange={(details) => {
          const nextPriority = details.value[0];
          if (nextPriority === undefined) {
            return;
          }
          if (nextPriority === "") {
            return;
          }
          persistTask(task.id, { priority: nextPriority });
        }}
        width="fit-content"
        flexShrink="0"
      >
        <Select.HiddenSelect />
        <Select.Control>
          <Select.Trigger
            title="Change priority"
            onMouseDown={(event) => event.stopPropagation()}
            fontSize="11px"
            fontWeight="700"
            background={priorityStyle.bg}
            color={priorityStyle.text}
            padding="0.2rem 0.45rem"
            borderRadius="999px"
            border="none"
            minHeight="auto"
            height="auto"
            cursor="pointer"
          >
            <Select.ValueText />
          </Select.Trigger>
        </Select.Control>
        <Select.Positioner>
          <Select.Content>
            {priorityOptions.items.map((item) => (
              <Select.Item item={item} key={item.value}>
                <Select.ItemText>{item.label}</Select.ItemText>
              </Select.Item>
            ))}
          </Select.Content>
        </Select.Positioner>
      </Select.Root>
    );
  }

  function renderDueField(task) {
    let isLate = false;
    if (isTaskDone(task) === false) {
      if (task.dueDate < todayString()) {
        isLate = true;
      }
    }
    let isEditingDue = false;
    if (editingId === task.id) {
      if (editingField === "due") {
        isEditingDue = true;
      }
    }

    let dueControl = (
      <Box fontSize="12px" color={dueColor(isLate)}>
        {duePrefix(isLate)}
        {formatDueLabel(task.dueDate)}
      </Box>
    );
    if (isEditingDue === true) {
      dueControl = (
        <Input
          type="date"
          style={{ ...inlineInputStyle, width: "138px" }}
          value={editValue}
          autoFocus
          onChange={(event) => {
            handleEditChange(event.target.value);
            commitEdit(task.id, "due", event.target.value);
            closeEdit();
          }}
          onBlur={() => handleFieldBlur(task.id, "due")}
          onKeyDown={handleEditKeyDown}
          onMouseDown={(event) => event.stopPropagation()}
          onClick={(event) => event.stopPropagation()}
        />
      );
    }

    let editButton = null;
    if (isEditingDue === false) {
      editButton = (
        <Button
          variant="plain"
          display="flex"
          alignItems="center"
          justifyContent="center"
          minWidth="auto"
          height="auto"
          color={brand}
          padding="0.15rem"
          borderRadius="4px"
          aria-label="Edit due date"
          title="Edit due date"
          _hover={{ background: brandSoft }}
          onMouseDown={(event) => event.stopPropagation()}
          onClick={(event) => {
            event.stopPropagation();
            startEdit(task, "due");
          }}
        >
          <FiEdit2 size={13} />
        </Button>
      );
    }

    return (
      <Flex align="center" gap="0.35rem" flexShrink="0">
        {dueControl}
        {editButton}
      </Flex>
    );
  }

  function renderDoingTimer(task) {
    const isSelected = selectedId === task.id;
    const displaySeconds = timerSeconds(isSelected, secondsLeft);
    let runningHere = false;
    if (isSelected === true) {
      if (isRunning === true) {
        runningHere = true;
      }
    }

    return (
      <Flex
        align="center"
        justify="space-between"
        gap="0.5rem"
        marginTop="0.75rem"
        paddingTop="0.65rem"
        borderTop={`1px solid ${brandLine}`}
        onMouseDown={(event) => event.stopPropagation()}
      >
        <Box fontSize="xl" fontWeight="800" color={brand} lineHeight="1">
          {formatTime(displaySeconds)}
        </Box>
        <Flex align="center" gap="0.35rem">
          <Button
            size="xs"
            background={brand}
            color="white"
            _hover={{ background: "#6f2408" }}
            onMouseDown={(event) => event.stopPropagation()}
            onClick={(event) => {
              event.stopPropagation();
              if (runningHere) {
                pauseCardTimer();
              } else {
                startCardTimer(task.id);
              }
            }}
          >
            {timerLabel(runningHere)}
          </Button>
          <Button
            size="xs"
            variant="outline"
            borderColor={brandLine}
            color="#6b7280"
            onMouseDown={(event) => event.stopPropagation()}
            onClick={(event) => {
              event.stopPropagation();
              resetCardTimer(task.id);
            }}
          >
            Reset
          </Button>
        </Flex>
      </Flex>
    );
  }

  function renderTaskCard(task, canDrag, showBoardAction, isBoard) {
    const isDragging = draggedId === task.id;
    const isEditing = editingId === task.id;
    const onBoard = isOnBoard(task);

    let timer = null;
    if (getColumn(task) === "doing") {
      timer = renderDoingTimer(task);
    }

    let boardAction = null;
    if (showBoardAction === true) {
      if (isTaskDone(task) === false) {
        if (onBoard === true) {
          boardAction = (
            <Box flexShrink="0" fontSize="11px" color="#6b7280">
              On board
            </Box>
          );
        } else {
          boardAction = (
            <Button
              size="xs"
              flexShrink="0"
              background={brand}
              color="white"
              _hover={{ background: "#6f2408" }}
              onMouseDown={(event) => event.stopPropagation()}
              onClick={() => addToBoard(task.id)}
            >
              Add to board
            </Button>
          );
        }
      }
    }

    let cardBody = (
      <Flex align="center" gap="0.5rem" whiteSpace="nowrap">
        {renderTitleField(task, false)}
        {renderPriorityField(task)}
        {renderDueField(task)}
        {boardAction}
        <Button
          variant="plain"
          flexShrink="0"
          minWidth="auto"
          height="auto"
          padding="0"
          fontSize="lg"
          lineHeight="1"
          color="#9ca3af"
          onMouseDown={(event) => event.stopPropagation()}
          onClick={() => deleteTask(task.id)}
          aria-label="Delete task"
        >
          x
        </Button>
      </Flex>
    );
    if (isBoard === true) {
      cardBody = (
        <Box>
          <Flex align="flex-start" justify="space-between" gap="0.6rem">
            {renderTitleField(task, true)}
            <Button
              variant="plain"
              flexShrink="0"
              minWidth="auto"
              height="auto"
              padding="0"
              fontSize="lg"
              lineHeight="1"
              color="#9ca3af"
              onMouseDown={(event) => event.stopPropagation()}
              onClick={() => deleteTask(task.id)}
              aria-label="Delete task"
            >
              x
            </Button>
          </Flex>
          <Flex wrap="wrap" align="center" gap="0.5rem" marginTop="0.75rem">
            {renderPriorityField(task)}
            {renderDueField(task)}
          </Flex>
          {timer}
        </Box>
      );
    }

    let canStartDrag = false;
    if (canDrag === true) {
      if (isEditing === false) {
        canStartDrag = true;
      }
    }

    return (
      <Box
        key={task.id}
        draggable={canStartDrag}
        onDragStart={(event) => {
          event.dataTransfer.setData("text/plain", task.id);
          event.dataTransfer.effectAllowed = "move";
          setDraggedId(task.id);
        }}
        onDragEnd={() => {
          setDraggedId("");
          setDropColumn("");
        }}
        background="white"
        borderRadius={cardRadius(isBoard)}
        padding={cardPadding(isBoard)}
        minHeight={cardMinHeight(isBoard)}
        marginBottom={cardMargin(isBoard)}
        cursor={cardCursor(canDrag)}
        opacity={cardOpacity(isDragging)}
        boxShadow="0 1px 1px rgba(82, 43, 9, 0.08), 0 0 0 1px rgba(82, 43, 9, 0.06)"
        _hover={{
          boxShadow:
            "0 4px 10px rgba(82, 43, 9, 0.12), 0 0 0 1px rgba(130, 43, 9, 0.12)",
        }}
      >
        {cardBody}
      </Box>
    );
  }

  function renderColumnItems(column, isActive) {
    if (column.items.length === 0) {
      return (
        <Box
          border={`1px dashed ${brandLine}`}
          borderRadius="6px"
          padding="1.25rem 0.75rem"
          textAlign="center"
          fontSize="sm"
          color="#9ca3af"
          background={dropEmptyBackground(isActive)}
        >
          {column.empty}
        </Box>
      );
    }
    const cards = [];
    for (const task of column.items) {
      cards.push(renderTaskCard(task, true, false, true));
    }
    return cards;
  }

  function renderDropColumn(column) {
    const isActive = dropColumn === column.id;

    return (
      <Flex
        key={column.id}
        direction="column"
        flex="1"
        minWidth="300px"
        maxWidth="420px"
        minHeight="calc(100vh - 230px)"
        background={laneBg}
        borderRadius="8px"
        border={dropBorder(isActive)}
        onDragOver={(event) => {
          event.preventDefault();
          setDropColumn(column.id);
        }}
        onDragLeave={(event) => {
          const stillInside = event.currentTarget.contains(event.relatedTarget);
          if (stillInside === false) {
            setDropColumn("");
          }
        }}
        onDrop={(event) => {
          event.preventDefault();
          const taskId = event.dataTransfer.getData("text/plain");
          if (taskId !== "") {
            column.onDrop(taskId);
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
            color="#4b5563"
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
          {renderColumnItems(column, isActive)}
        </Box>
      </Flex>
    );
  }

  function renderLoadError() {
    if (loadError === "") {
      return null;
    }
    return (
      <Box color="#b42318" fontSize="sm" marginBottom="0.75rem">
        {loadError}
      </Box>
    );
  }

  function renderBacklog() {
    if (activeTab !== "backlog") {
      return null;
    }
    const cards = [];
    for (const task of openTasks) {
      cards.push(renderTaskCard(task, false, true));
    }
    return (
      <Box>
        <Box fontSize="sm" color="#6b7280" marginBottom="0.85rem">
          Click Add task, then edit the name, priority, or due date.
        </Box>
        <Box
          width="100%"
          background={laneBg}
          borderRadius="8px"
          padding="0.7rem 0.85rem 0.85rem"
          minHeight="calc(100vh - 260px)"
        >
          <Flex justify="space-between" align="center" marginBottom="0.55rem">
            <Box
              fontSize="12px"
              fontWeight="700"
              letterSpacing="0.04em"
              textTransform="uppercase"
              color="#4b5563"
            >
              List of tasks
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
              {openTasks.length}
            </Box>
          </Flex>
          {cards}
          <Button
            variant="plain"
            width="100%"
            display="flex"
            alignItems="center"
            justifyContent="center"
            gap="0.4rem"
            marginTop="0.15rem"
            padding="0.7rem 0.85rem"
            border={`1.5px dashed ${brand}`}
            borderRadius="8px"
            background="transparent"
            color={brand}
            fontSize="sm"
            fontWeight="700"
            _hover={{ background: brandSoft }}
            onClick={addTask}
          >
            <Box as="span" fontSize="lg" lineHeight="1">
              +
            </Box>
            Add task
          </Button>
        </Box>
      </Box>
    );
  }

  function renderBoard() {
    if (activeTab !== "board") {
      return null;
    }
    return (
      <Flex gap="0.75rem" align="flex-start" overflowX="auto">
        {renderDropColumn({
          id: "todo",
          label: "To do",
          items: todoTasks,
          empty: "Drag tasks here",
          onDrop: (taskId) => moveToColumn(taskId, "todo"),
        })}
        {renderDropColumn({
          id: "doing",
          label: "In progress",
          items: doingTasks,
          empty: "Drag tasks here",
          onDrop: (taskId) => moveToColumn(taskId, "doing"),
        })}
        {renderDropColumn({
          id: "done",
          label: "Done",
          items: doneTasks,
          empty: "Drag tasks here",
          onDrop: (taskId) => moveToColumn(taskId, "done"),
        })}
      </Flex>
    );
  }

  function renderHistory() {
    if (activeTab !== "previous") {
      return null;
    }
    let history = (
      <Box
        background="white"
        border={`1px solid ${brandLine}`}
        borderRadius="8px"
        padding="1.25rem"
        fontSize="sm"
        color="#9ca3af"
      >
        No completed tasks yet.
      </Box>
    );
    if (previousTasks.length > 0) {
      const cards = [];
      for (const task of previousTasks) {
        cards.push(renderTaskCard(task, false));
      }
      history = cards;
    }
    return (
      <Box maxWidth="520px">
        <Box fontSize="sm" color="#6b7280" marginBottom="0.75rem">
          Completed tasks
        </Box>
        {history}
      </Box>
    );
  }

  return (
    <Box background={pageBg}>
      <Flex
        gap="1.25rem"
        marginBottom="1rem"
        borderBottom={`1px solid ${brandLine}`}
      >
        {tabs.map((tab) => {
          const isActive = activeTab === tab.id;
          return (
            <Button
              key={tab.id}
              variant="plain"
              padding="0.55rem 0.1rem 0.65rem"
              fontSize="sm"
              fontWeight={tabWeight(isActive)}
              color={tabColor(isActive)}
              borderBottom={tabBorder(isActive)}
              onClick={() => setActiveTab(tab.id)}
            >
              {tab.label}
            </Button>
          );
        })}
      </Flex>

      {renderLoadError()}
      {renderBacklog()}
      {renderBoard()}
      {renderHistory()}
    </Box>
  );
}
