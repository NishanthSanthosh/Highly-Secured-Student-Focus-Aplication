import { useEffect, useRef, useState } from "react";
import { Box, Button, Flex, Input, Table } from "@chakra-ui/react";
import { useAuth } from "react-oidc-context";
import { usernameFromUser } from "@/auth/cognito";
import { apiRequest, errorMessage } from "@/api/client";
import {
  hasPendingWrites,
  peekCache,
  putCache,
  writeFinished,
  writeStarted,
} from "@/api/cache";

const brand = "#c2410c";
const brandSoft = "#ffedd5";
const brandLine = "#fed7aa";
const pageBg = "#f7f3f0";

const levels = [
  { name: "Beginner", min: 0 },
  { name: "Intermediate", min: 21 },
  { name: "Advanced", min: 40 },
  { name: "Pro", min: 90 },
];

function storageKey(username) {
  let owner = username;
  if (owner === undefined) {
    owner = "guest";
  }
  if (owner === null) {
    owner = "guest";
  }
  if (owner === "") {
    owner = "guest";
  }
  return `student-focus-habits:${owner}`;
}

function dateKey(date) {
  const month = String(date.getMonth() + 1).padStart(2, "0");
  const day = String(date.getDate()).padStart(2, "0");
  return `${date.getFullYear()}-${month}-${day}`;
}

function parseKey(key) {
  const [year, month, day] = key.split("-").map(Number);
  return new Date(year, month - 1, day);
}

function textOrBlank(value) {
  if (value === undefined) {
    return "";
  }
  if (value === null) {
    return "";
  }
  return value;
}

function textOrDash(value) {
  const text = textOrBlank(value);
  if (text === "") {
    return "-";
  }
  return text;
}

function objectOrEmpty(value) {
  if (value === undefined) {
    return {};
  }
  if (value === null) {
    return {};
  }
  return value;
}

function addDays(date, days) {
  const next = new Date(date);
  next.setDate(next.getDate() + days);
  return next;
}

function startOfWeek(offset) {
  const today = new Date();
  today.setHours(0, 0, 0, 0);
  const day = today.getDay();
  let mondayOffset = 1 - day;
  if (day === 0) {
    mondayOffset = -6;
  }
  return addDays(today, mondayOffset + offset * 7);
}

function todayKey() {
  const today = new Date();
  today.setHours(0, 0, 0, 0);
  return dateKey(today);
}

function habitFromStorage(habit) {
  const checks = {};
  const savedChecks = objectOrEmpty(habit.checks);
  for (const [key, done] of Object.entries(savedChecks)) {
    if (done) {
      checks[key] = true;
    }
  }
  return {
    id: String(habit.id),
    name: textOrBlank(habit.name),
    cue: textOrBlank(habit.cue),
    twoMinute: textOrBlank(habit.twoMinute),
    identity: textOrBlank(habit.identity),
    checks,
  };
}

// Habits saved in the browser before the backend existed.
function loadLegacyHabits(username) {
  const raw = localStorage.getItem(storageKey(username));
  if (raw === null) {
    return [];
  }
  if (raw === "") {
    return [];
  }
  try {
    const list = JSON.parse(raw);
    if (Array.isArray(list)) {
      return list.map(habitFromStorage);
    }
    return [];
  } catch {
    return [];
  }
}

function clearLegacyHabits(username) {
  localStorage.removeItem(storageKey(username));
}

function habitFromApi(habit) {
  return habitFromStorage({ ...habit, id: habit.habitId });
}

function habitBody(habit) {
  return {
    habitId: habit.id,
    name: habit.name,
    cue: habit.cue,
    twoMinute: habit.twoMinute,
    identity: habit.identity,
    checks: habit.checks,
  };
}

function newHabitId() {
  return String(Date.now());
}

async function apiGetHabits() {
  const data = await apiRequest("/habits", {}, "Could not load habits");
  if (Array.isArray(data) === false) {
    return [];
  }
  // Newest first, matching how new habits are added to the top of the list.
  return data
    .map(habitFromApi)
    .sort((a, b) => b.id.localeCompare(a.id, undefined, { numeric: true }));
}

function apiCreateHabit(habit) {
  return apiRequest(
    "/habits",
    { method: "POST", body: JSON.stringify(habitBody(habit)) },
    "Could not create habit",
  );
}

function apiDeleteHabit(id) {
  return apiRequest(
    `/habits/${encodeURIComponent(id)}`,
    { method: "DELETE" },
    "Could not delete habit",
  );
}

function apiSetCheck(id, key, done) {
  return apiRequest(
    `/habits/${encodeURIComponent(id)}/checks/${key}`,
    { method: "PATCH", body: JSON.stringify({ done }) },
    "Could not save check-in",
  );
}

function streakCount(checks) {
  const today = new Date();
  today.setHours(0, 0, 0, 0);
  let cursor = new Date(today);
  const todayIsChecked = checks[dateKey(cursor)] === true;
  if (todayIsChecked === false) {
    cursor = addDays(cursor, -1);
  }
  let count = 0;
  while (checks[dateKey(cursor)] === true) {
    count += 1;
    cursor = addDays(cursor, -1);
  }
  return count;
}

function isComeback(checks, key) {
  const chosenDayIsChecked = checks[key] === true;
  if (chosenDayIsChecked === false) {
    return false;
  }
  const day = parseKey(key);
  const yesterday = dateKey(addDays(day, -1));
  const before = dateKey(addDays(day, -2));
  if (checks[yesterday] === true) {
    return false;
  }
  if (checks[before] === true) {
    return true;
  }
  return false;
}

function needsComeback(checks) {
  const hasHistory = hasAnyCheckedDay(checks);
  const today = new Date();
  today.setHours(0, 0, 0, 0);
  if (hasHistory === false) {
    return false;
  }
  if (checks[dateKey(today)] === true) {
    return false;
  }
  if (checks[dateKey(addDays(today, -1))] === true) {
    return false;
  }
  return true;
}

function hasAnyCheckedDay(checks) {
  for (const done of Object.values(checks)) {
    if (done === true) {
      return true;
    }
  }
  return false;
}

function pointsForStreakDay(day) {
  if (day <= 10) {
    return 1;
  }
  if (day <= 21) {
    return 2;
  }
  if (day <= 40) {
    return 3;
  }
  return 5;
}

function habitPoints(habit) {
  const dates = [];
  for (const key of Object.keys(habit.checks)) {
    if (habit.checks[key] === true) {
      dates.push(key);
    }
  }
  dates.sort();
  let points = 0;
  let streakDay = 0;
  let previous = "";

  for (const key of dates) {
    let continues = false;
    const missingPreviousDate = previous === "";
    if (missingPreviousDate === false) {
      const nextExpectedDay = dateKey(addDays(parseKey(previous), 1));
      if (nextExpectedDay === key) {
        continues = true;
      }
    }
    if (continues === true) {
      streakDay += 1;
    } else {
      streakDay = 1;
    }
    points += pointsForStreakDay(streakDay);
    previous = key;
  }

  return points;
}

function levelFor(days) {
  let current = levels[0];
  for (const level of levels) {
    if (days >= level.min) {
      current = level;
    }
  }
  const next = levels.find((level) => level.min > days);
  let nextLevel = null;
  const missingNextLevel = next === undefined;
  if (missingNextLevel === false) {
    nextLevel = next.min;
  }
  return { name: current.name, next: nextLevel };
}

function totalPointsFor(habits) {
  let total = 0;
  for (const habit of habits) {
    total += habitPoints(habit);
  }
  return total;
}

function bestStreakFor(habits) {
  let best = 0;
  for (const habit of habits) {
    best = Math.max(best, streakCount(habit.checks));
  }
  return best;
}

function habitsDoneToday(habits, today) {
  let total = 0;
  for (const habit of habits) {
    if (habit.checks[today] === true) {
      total += 1;
    }
  }
  return total;
}

function comebackCountFor(habits) {
  let total = 0;
  for (const habit of habits) {
    for (const key of Object.keys(habit.checks)) {
      if (isComeback(habit.checks, key)) {
        total += 1;
      }
    }
  }
  return total;
}

function currentUsername(user) {
  return usernameFromUser(user);
}

function levelHint(level, bestStreak) {
  if (level.next === null) {
    return "Pro";
  }
  return `${level.next - bestStreak} days to next level`;
}

function todayScore(doneToday, habits) {
  return `${doneToday}/${habits.length}`;
}

function todayHeaderBackground(key, today) {
  if (key === today) {
    return "#fed7aa";
  }
  return undefined;
}

function todayCellBackground(key, today) {
  if (key === today) {
    return "#fff7ed";
  }
  return undefined;
}

function identityText(identity) {
  if (identity === "") {
    return "-";
  }
  return `I am someone who ${identity}`;
}

function dayState(checks, key, today) {
  const done = checks[key] === true;
  let missed = false;
  if (done === false) {
    if (key < today) {
      missed = true;
    }
  }
  return { done, missed };
}

function dayButtonBorder(done, missed) {
  if (done === true) {
    return "#16a34a";
  }
  if (missed === true) {
    return "#dc2626";
  }
  return brandLine;
}

function dayButtonBackground(done, missed) {
  if (done === true) {
    return "#16a34a";
  }
  if (missed === true) {
    return "#dc2626";
  }
  return "white";
}

function dayButtonText(done, missed) {
  if (done === true) {
    return "\u2713";
  }
  if (missed === true) {
    return "x";
  }
  return "";
}

function warningBox(warn) {
  if (warn === false) {
    return null;
  }
  return (
    <Box fontSize="11px" color={brand} marginTop="0.2rem">
      Never miss twice. Do the 2-minute version.
    </Box>
  );
}

const headerCell = {
  textAlign: "left",
  fontSize: "11px",
  fontWeight: 700,
  letterSpacing: "0.04em",
  textTransform: "uppercase",
  color: "#4b5563",
  padding: "0.7rem 0.65rem",
  borderBottom: `1px solid ${brandLine}`,
  whiteSpace: "nowrap",
};

const bodyCell = {
  padding: "0.65rem",
  borderBottom: `1px solid ${brandLine}`,
  verticalAlign: "middle",
  fontSize: "14px",
};

const fieldStyle = {
  width: "100%",
  padding: "0.4rem 0.5rem",
  borderRadius: "6px",
  border: `1px solid ${brandLine}`,
  background: "white",
  fontSize: "13px",
  outline: "none",
};

export default function HabitTracker() {
  const auth = useAuth();
  const username = currentUsername(auth.user);
  const cacheKey = `habits:${username}`;
  const [habits, setHabits] = useState(() => peekCache(cacheKey) ?? []);
  // Habits seen on an earlier visit show straight away while fresh ones load.
  const [loading, setLoading] = useState(() => peekCache(cacheKey) === undefined);
  // True once `habits` reflects the server (fetched now or cached earlier).
  const haveServerDataRef = useRef(peekCache(cacheKey) !== undefined);
  const [errorText, setErrorText] = useState("");
  const [weekOffset, setWeekOffset] = useState(0);
  const [draft, setDraft] = useState({
    name: "",
    cue: "",
    twoMinute: "",
    identity: "",
  });
  // Requests run one after another so quick clicks reach the server in order.
  const saveChainRef = useRef(Promise.resolve());

  useEffect(() => {
    let cancelled = false;

    async function load() {
      try {
        const saved = await apiGetHabits();
        if (cancelled) {
          return;
        }
        // A change still on its way to the server is not in `saved` yet, so
        // keep what is on screen in that case.
        if (hasPendingWrites() === false) {
          setHabits(saved);
          haveServerDataRef.current = true;
        }
        setLoading(false);

        // Move habits that were only stored in this browser up to the server.
        const savedIds = new Set(saved.map((habit) => habit.id));
        const legacy = loadLegacyHabits(username).filter(
          (habit) => savedIds.has(habit.id) === false,
        );
        if (legacy.length === 0) {
          clearLegacyHabits(username);
          return;
        }
        for (const habit of legacy) {
          await apiCreateHabit(habit);
        }
        clearLegacyHabits(username);
        if (cancelled === false) {
          setHabits((current) => [...legacy, ...current]);
        }
      } catch (err) {
        if (cancelled === false) {
          setLoading(false);
          setErrorText(errorMessage(err, "Could not load habits"));
        }
      }
    }

    load();
    return () => {
      cancelled = true;
    };
  }, [username]);

  // Keep the cached copy in step with every change made on this page.
  useEffect(() => {
    if (haveServerDataRef.current) {
      putCache(cacheKey, habits);
    }
  }, [habits, cacheKey]);

  function save(request, undo) {
    writeStarted();
    saveChainRef.current = saveChainRef.current
      .then(request)
      .then(() => setErrorText(""))
      .catch((err) => {
        undo();
        setErrorText(errorMessage(err, "Could not save changes"));
      })
      .finally(writeFinished);
  }

  function addHabit() {
    const name = draft.name.trim();
    if (name === "") {
      return;
    }
    const habit = habitFromStorage({
      id: newHabitId(),
      name,
      cue: draft.cue.trim(),
      twoMinute: draft.twoMinute.trim(),
      identity: draft.identity.trim(),
      checks: {},
    });
    setHabits((current) => [habit, ...current]);
    setDraft({ name: "", cue: "", twoMinute: "", identity: "" });
    save(
      () => apiCreateHabit(habit),
      () => setHabits((current) => current.filter((h) => h.id !== habit.id)),
    );
  }

  function deleteHabit(id) {
    const removed = habits.find((habit) => habit.id === id);
    if (removed === undefined) {
      return;
    }
    setHabits((current) => current.filter((habit) => habit.id !== id));
    save(
      () => apiDeleteHabit(id),
      () => setHabits((current) => [removed, ...current]),
    );
  }

  function setCheck(id, key, done) {
    setHabits((current) =>
      current.map((habit) => {
        if (habit.id !== id) {
          return habit;
        }
        const checks = { ...habit.checks };
        if (done) {
          checks[key] = true;
        } else {
          delete checks[key];
        }
        return { ...habit, checks };
      }),
    );
  }

  function toggleDay(id, key) {
    const habit = habits.find((item) => item.id === id);
    if (habit === undefined) {
      return;
    }
    const done = habit.checks[key] !== true;
    setCheck(id, key, done);
    save(
      () => apiSetCheck(id, key, done),
      () => setCheck(id, key, done === false),
    );
  }

  const weekStart = startOfWeek(weekOffset);
  const days = Array.from({ length: 7 }, (_, index) =>
    addDays(weekStart, index),
  );
  const today = todayKey();
  const totalPoints = totalPointsFor(habits);
  const bestStreak = bestStreakFor(habits);
  const level = levelFor(bestStreak);
  const doneToday = habitsDoneToday(habits, today);
  const comebacks = comebackCountFor(habits);

  function renderEmptyHabitRow() {
    return (
      <Table.Row>
        <Table.Cell
          colSpan={13}
          style={{ ...bodyCell, textAlign: "center", color: "#9ca3af" }}
        >
          {loading ? "Loading habits..." : "Add a small habit you can finish in two minutes."}
        </Table.Cell>
      </Table.Row>
    );
  }

  function renderHabitRow(habit) {
    const streak = streakCount(habit.checks);
    const warn = needsComeback(habit.checks);

    return (
      <Table.Row key={habit.id}>
        <Table.Cell style={bodyCell}>
          <Box fontWeight="700" color="#1f2937">
            {habit.name}
          </Box>
          {warningBox(warn)}
        </Table.Cell>
        <Table.Cell style={{ ...bodyCell, color: "#4b5563" }}>
          {textOrDash(habit.cue)}
        </Table.Cell>
        <Table.Cell style={{ ...bodyCell, color: "#4b5563" }}>
          {textOrDash(habit.twoMinute)}
        </Table.Cell>
        <Table.Cell style={{ ...bodyCell, color: "#4b5563" }}>
          {identityText(habit.identity)}
        </Table.Cell>
        {days.map((day) => {
          const key = dateKey(day);
          const state = dayState(habit.checks, key, today);
          return (
            <Table.Cell
              key={key}
              style={{
                ...bodyCell,
                textAlign: "center",
                background: todayCellBackground(key, today),
              }}
            >
              <Button
                variant="plain"
                width="28px"
                height="28px"
                minWidth="28px"
                padding="0"
                borderRadius="999px"
                border={`1.5px solid ${dayButtonBorder(state.done, state.missed)}`}
                background={dayButtonBackground(state.done, state.missed)}
                color="white"
                fontWeight="700"
                fontSize="14px"
                lineHeight="1"
                display="inline-flex"
                alignItems="center"
                justifyContent="center"
                aria-label={`${habit.name} on ${key}`}
                aria-pressed={state.done}
                onClick={() => toggleDay(habit.id, key)}
              >
                {dayButtonText(state.done, state.missed)}
              </Button>
            </Table.Cell>
          );
        })}
        <Table.Cell
          style={{
            ...bodyCell,
            textAlign: "center",
            fontWeight: 700,
            color: brand,
          }}
        >
          {streak}
        </Table.Cell>
        <Table.Cell
          style={{
            ...bodyCell,
            textAlign: "center",
            fontWeight: 700,
          }}
        >
          {habitPoints(habit)}
        </Table.Cell>
        <Table.Cell style={{ ...bodyCell, textAlign: "center" }}>
          <Button
            variant="plain"
            minWidth="auto"
            height="auto"
            padding="0"
            fontSize="lg"
            lineHeight="1"
            color="#9ca3af"
            aria-label="Delete habit"
            onClick={() => deleteHabit(habit.id)}
          >
            x
          </Button>
        </Table.Cell>
      </Table.Row>
    );
  }

  function renderHabitRows() {
    if (habits.length === 0) {
      return renderEmptyHabitRow();
    }
    return habits.map((habit) => renderHabitRow(habit));
  }

  return (
    <Box background={pageBg}>
      {errorText === "" ? null : (
        <Box color="#b42318" fontSize="sm" marginBottom="0.75rem">
          {errorText}
        </Box>
      )}
      <Flex gap="0.75rem" wrap="wrap" marginBottom="0.9rem">
        <ScoreCard
          label="Identity level"
          value={level.name}
          hint="Longest streak"
        />
        <ScoreCard
          label="Points"
          value={totalPoints}
          hint={levelHint(level, bestStreak)}
        />
        <ScoreCard
          label="Today"
          value={todayScore(doneToday, habits)}
          hint="1% better"
        />
        <ScoreCard
          label="Best streak"
          value={bestStreak}
          hint={`${comebacks} comebacks`}
        />
      </Flex>

      <Box
        background="white"
        border={`1px solid ${brandLine}`}
        borderRadius="10px"
        padding="0.85rem"
        marginBottom="0.85rem"
      >
        <Box
          fontSize="12px"
          fontWeight="700"
          letterSpacing="0.04em"
          textTransform="uppercase"
          color="#4b5563"
          marginBottom="0.55rem"
        >
          New habit
        </Box>
        <Flex gap="0.5rem" wrap="wrap" align="end">
          <Field
            label="Habit"
            value={draft.name}
            placeholder="Read 10 pages"
            onChange={(name) => setDraft({ ...draft, name })}
            onEnter={addHabit}
          />
          <Field
            label="Cue - obvious"
            value={draft.cue}
            placeholder="After I sit at my desk"
            onChange={(cue) => setDraft({ ...draft, cue })}
            onEnter={addHabit}
          />
          <Field
            label="2 minutes - easy"
            value={draft.twoMinute}
            placeholder="Open the book"
            onChange={(twoMinute) => setDraft({ ...draft, twoMinute })}
            onEnter={addHabit}
          />
          <Field
            label="I am someone who"
            value={draft.identity}
            placeholder="reads every day"
            onChange={(identity) => setDraft({ ...draft, identity })}
            onEnter={addHabit}
          />
          <Button
            variant="plain"
            padding="0.45rem 0.85rem"
            borderRadius="8px"
            background={brand}
            color="white"
            fontSize="sm"
            fontWeight="700"
            _hover={{ background: "#9a3412" }}
            onClick={addHabit}
          >
            Add habit
          </Button>
        </Flex>
      </Box>

      <Flex align="center" justify="space-between" marginBottom="0.55rem">
        <Button
          variant="plain"
          padding="0"
          fontSize="sm"
          color={brand}
          fontWeight="700"
          onClick={() => setWeekOffset((value) => value - 1)}
        >
          Previous week
        </Button>
        <Box fontSize="sm" fontWeight="700" color="#1f2937">
          {weekStart.toLocaleDateString(undefined, {
            month: "short",
            day: "numeric",
          })}
          {" - "}
          {addDays(weekStart, 6).toLocaleDateString(undefined, {
            month: "short",
            day: "numeric",
          })}
        </Box>
        <Button
          variant="plain"
          padding="0"
          fontSize="sm"
          color={brand}
          fontWeight="700"
          onClick={() => setWeekOffset((value) => value + 1)}
        >
          Next week
        </Button>
      </Flex>

      <Box
        background="white"
        border={`1px solid ${brandLine}`}
        borderRadius="10px"
        overflowX="auto"
      >
        <Table.Root
          width="100%"
          style={{ borderCollapse: "collapse", minWidth: "980px" }}
        >
          <Table.Header background={brandSoft}>
            <Table.Row>
              <Table.ColumnHeader style={headerCell}>Habit</Table.ColumnHeader>
              <Table.ColumnHeader style={headerCell}>Cue</Table.ColumnHeader>
              <Table.ColumnHeader style={headerCell}>
                2 minutes
              </Table.ColumnHeader>
              <Table.ColumnHeader style={headerCell}>
                Identity
              </Table.ColumnHeader>
              {days.map((day) => {
                const key = dateKey(day);
                return (
                  <Table.ColumnHeader
                    key={key}
                    style={{
                      ...headerCell,
                      textAlign: "center",
                      background: todayHeaderBackground(key, today),
                    }}
                  >
                    {day.toLocaleDateString(undefined, { weekday: "short" })}
                    <Box
                      fontWeight="500"
                      textTransform="none"
                      letterSpacing="0"
                    >
                      {day.getDate()}
                    </Box>
                  </Table.ColumnHeader>
                );
              })}
              <Table.ColumnHeader
                style={{ ...headerCell, textAlign: "center" }}
              >
                Streak
              </Table.ColumnHeader>
              <Table.ColumnHeader
                style={{ ...headerCell, textAlign: "center" }}
              >
                Pts
              </Table.ColumnHeader>
              <Table.ColumnHeader style={{ ...headerCell, width: "40px" }} />
            </Table.Row>
          </Table.Header>
          <Table.Body>{renderHabitRows()}</Table.Body>
        </Table.Root>
      </Box>
    </Box>
  );
}

function ScoreCard({ label, value, hint }) {
  return (
    <Box
      flex="1"
      minWidth="140px"
      background="white"
      border={`1px solid ${brandLine}`}
      borderRadius="10px"
      padding="0.75rem 0.85rem"
    >
      <Box
        fontSize="11px"
        fontWeight="700"
        letterSpacing="0.04em"
        textTransform="uppercase"
        color="#6b7280"
      >
        {label}
      </Box>
      <Box fontSize="xl" fontWeight="800" color={brand} lineHeight="1.2">
        {value}
      </Box>
      <Box fontSize="12px" color="#6b7280">
        {hint}
      </Box>
    </Box>
  );
}

function Field({ label, value, placeholder, onChange, onEnter }) {
  return (
    <Box flex="1" minWidth="160px">
      <Box fontSize="11px" color="#6b7280" marginBottom="0.2rem">
        {label}
      </Box>
      <Input
        style={fieldStyle}
        value={value}
        placeholder={placeholder}
        onChange={(event) => onChange(event.target.value)}
        onKeyDown={(event) => {
          if (event.key === "Enter") {
            onEnter();
          }
        }}
      />
    </Box>
  );
}
