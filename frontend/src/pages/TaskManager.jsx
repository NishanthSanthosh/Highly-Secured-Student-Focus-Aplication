import { useEffect, useRef, useState } from "react";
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
import { currentAccessToken, usernameFromUser } from "@/auth/cognito";
import { API_BASE } from "@/api/client";
import {
  hasPendingWrites,
  peekCache,
  putCache,
  writeFinished,
  writeStarted,
} from "@/api/cache";
import { theme } from "@/theme";

const brand = theme.brand;
const brandSoft = theme.brandSoft;
const brandLine = theme.line;
const pageBg = "transparent";
const laneBg = "#ffedd5";
const POMODORO_SECONDS = 25 * 60;
const TASKS_API = API_BASE;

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

function authHeaders() {
  const token = currentAccessToken();
  if (token === "") {
    throw new Error("missing token");
  }
  return {
    Authorization: "Bearer " + token,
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
  padding: "0.3rem 0.5rem",
  borderRadius: "8px",
  border: `1px solid ${brandLine}`,
  background: "white",
  fontSize: "14px",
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
  return "15px";
}

function titleBoxFontSize(isBoard) {
  if (isBoard === true) {
    return "15px";
  }
  return "15px";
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
      <Box as="span" color={theme.muted} fontWeight="500">
        Untitled task
      </Box>
    );
  }
  if (title === "") {
    return (
      <Box as="span" color={theme.muted} fontWeight="500">
        Untitled task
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
  return theme.muted;
}

function duePrefix(isLate) {
  if (isLate === true) {
    return "Overdue ";
  }
  return "";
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
    return "12px";
  }
  return "0";
}

function cardPadding(isBoard) {
  if (isBoard === true) {
    return "0.95rem 1rem 0.85rem";
  }
  return "0.85rem 1rem";
}

function cardMinHeight(isBoard) {
  if (isBoard === true) {
    return "120px";
  }
  return "auto";
}

function cardMargin(isBoard) {
  if (isBoard === true) {
    return "0.55rem";
  }
  return "0";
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
  return theme.muted;
}

export default function TaskManager() {
  const auth = useAuth();
  const cacheKey = `tasks:${usernameFromUser(auth.user)}`;
  // Tasks seen on an earlier visit show straight away while fresh ones load.
  const cached = peekCache(cacheKey);
  const [tasks, setTasks] = useState(() => (cached === undefined ? [] : cached.tasks));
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
  const tasksRef = useRef(cached === undefined ? [] : cached.tasks);
  const unsavedIdsRef = useRef(new Set());
  const savedIdsRef = useRef(new Set(cached === undefined ? [] : cached.saved));
  // True when the page started from the cache rather than an empty list.
  const startedFromCacheRef = useRef(cached !== undefined);
  // True once the list on screen reflects the server (fetched or cached).
  const haveServerDataRef = useRef(cached !== undefined);
  // True once the student has changed anything on this visit.
  const touchedRef = useRef(false);
  const saveChainRef = useRef(Promise.resolve());

  // Keeps the cached copy in step with the list. Rows that only exist on
  // screen (a new task with no title yet) are left out.
  function remember() {
    if (haveServerDataRef.current) {
      putCache(cacheKey, {
        tasks: tasksRef.current.filter(
          (task) => unsavedIdsRef.current.has(task.id) === false,
        ),
        saved: [...savedIdsRef.current],
      });
    }
  }

  function applyTasks(nextList, fromServer = false) {
    if (fromServer === false) {
      touchedRef.current = true;
    }
    tasksRef.current = nextList;
    setTasks(nextList);
    remember();
  }

  useEffect(() => {
    let cancelled = false;
    apiGetTasks()
      .then((list) => {
        if (cancelled === false) {
          // Keep what is on screen if the student has changed something
          // that has not reached the server yet.
          if (startedFromCacheRef.current) {
            if (touchedRef.current || hasPendingWrites()) {
              haveServerDataRef.current = true;
              return;
            }
          }
          savedIdsRef.current = new Set(list.map((task) => task.id));
          unsavedIdsRef.current = new Set();
          haveServerDataRef.current = true;
          applyTasks(list, true);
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
    writeStarted();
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
        remember();
      })
      .catch((err) => {
        savedIdsRef.current.delete(taskId);
        setLoadError(messageOr(err.message, "Could not save task"));
      })
      .finally(writeFinished);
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
      writeStarted();
      apiDeleteTask(taskId)
        .catch((err) => {
          setLoadError(messageOr(err.message, "Could not delete task"));
        })
        .finally(writeFinished);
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
    { id: "backlog", label: "Inbox" },
    { id: "board", label: "Board" },
    { id: "previous", label: "Done" },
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
        color={theme.text}
        lineHeight={titleLineHeight(isBoard)}
        overflow={titleOverflow(isBoard)}
        textOverflow={titleTextOverflow(isBoard)}
        whiteSpace={titleWhiteSpace(isBoard)}
        cursor="text"
        borderRadius="8px"
        padding="0.15rem 0.3rem"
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
      <Flex
        align="center"
        gap="0.35rem"
        fontSize="12px"
        fontWeight="500"
        color={dueColor(isLate)}
        padding="0.22rem 0.55rem"
        borderRadius="999px"
        cursor="pointer"
        title="Change due date"
        _hover={{ background: brandSoft }}
        onMouseDown={(event) => event.stopPropagation()}
        onClick={(event) => {
          event.stopPropagation();
          startEdit(task, "due");
        }}
      >
        <FiCalendar size={13} />
        <Box>
          {duePrefix(isLate)}
          {formatDueLabel(task.dueDate)}
        </Box>
      </Flex>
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

    return (
      <Flex align="center" gap="0.35rem" flexShrink="0">
        {dueControl}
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
            _hover={{ background: "#9a3412" }}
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
          );
        } else {
          boardAction = (
            <Button
              size="xs"
              flexShrink="0"
              variant="outline"
              borderColor={brandLine}
              color={theme.text}
              background="white"
              _hover={{ background: brandSoft, borderColor: brand }}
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
      <Flex align="center" justify="space-between" gap="1rem">
        {renderTitleField(task, false)}
        <Flex align="center" gap="0.55rem" flexShrink="0">
          {renderPriorityField(task)}
          {renderDueField(task)}
          {boardAction}
          <Button
            variant="plain"
            flexShrink="0"
            minWidth="auto"
            height="auto"
            padding="0.3rem"
            color={theme.muted}
            borderRadius="8px"
            _hover={{ background: "#fde8e8", color: "#b42318" }}
            onMouseDown={(event) => event.stopPropagation()}
            onClick={() => deleteTask(task.id)}
            aria-label="Delete task"
          >
            <FiTrash2 size={15} />
          </Button>
        </Flex>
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
              padding="0.25rem"
              color={theme.muted}
              borderRadius="8px"
              _hover={{ background: "#fde8e8", color: "#b42318" }}
              onMouseDown={(event) => event.stopPropagation()}
              onClick={() => deleteTask(task.id)}
              aria-label="Delete task"
            >
              <FiTrash2 size={15} />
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

    let rowBorder = "none";
    let rowBorderBottom = "1px solid " + brandLine;
    let rowShadow = "none";
    let rowHover = "#fffaf5";
    if (isBoard === true) {
      rowBorder = "1px solid " + brandLine;
      rowBorderBottom = "none";
      rowShadow = "0 1px 2px rgba(31, 23, 20, 0.04)";
      rowHover = "white";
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
        border={rowBorder}
        borderBottom={rowBorderBottom}
        boxShadow={rowShadow}
        _hover={{
          background: rowHover,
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
          borderRadius="12px"
          padding="1.5rem 0.85rem"
          textAlign="center"
          fontSize="13px"
          color={theme.muted}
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
        minWidth="260px"
        minHeight="calc(100vh - 250px)"
        background={laneBg}
        borderRadius="16px"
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
    let listBody = cards;
    if (openTasks.length === 0) {
      listBody = (
        <Box
          padding="2.5rem 1.25rem"
          textAlign="center"
          color={theme.muted}
          fontSize="14px"
        >
          No open tasks. Add one to start the week.
        </Box>
      );
    }

    return (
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
        {listBody}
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
    );
  }

  function renderBoard() {
    if (activeTab !== "board") {
      return null;
    }
    return (
      <Flex gap="0.75rem" align="flex-start" overflowX="auto" width="100%">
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
        background={theme.card}
        border={"1px solid " + brandLine}
        borderRadius="16px"
        padding="1.5rem"
        fontSize="14px"
        color={theme.muted}
      >
        No completed tasks yet.
      </Box>
    );
    if (previousTasks.length > 0) {
      const cards = [];
      for (const task of previousTasks) {
        cards.push(renderTaskCard(task, false));
      }
      history = (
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
          {cards}
        </Box>
      );
    }
    return <Box width="100%">{history}</Box>;
  }

  return (
    <Box background={pageBg}>
      <Flex
        gap="0.35rem"
        marginBottom="1.1rem"
        background={theme.card}
        border={"1px solid " + brandLine}
        borderRadius="12px"
        padding="0.3rem"
        width="fit-content"
      >
        {tabs.map((tab) => {
          const isActive = activeTab === tab.id;
          let tabBackground = "transparent";
          if (isActive === true) {
            tabBackground = theme.brandSoft;
          }
          return (
            <Button
              key={tab.id}
              variant="plain"
              padding="0.45rem 0.9rem"
              fontSize="13px"
              fontWeight={tabWeight(isActive)}
              color={tabColor(isActive)}
              background={tabBackground}
              borderRadius="9px"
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
