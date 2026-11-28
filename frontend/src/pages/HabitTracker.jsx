import { useEffect, useState } from "react";
import { Box, Button, Flex, Input, Table } from "@chakra-ui/react";
import { useAuth } from "react-oidc-context";
import { usernameFromUser } from "@/auth/cognito";
import { apiRequest, errorMessage } from "@/api/client";
import { peekCache, putCache } from "@/api/cache";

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

const headerCell = {
  textAlign: "left",
  fontSize: "11px",
  fontWeight: 700,
  letterSpacing: "0.04em",
  textTransform: "uppercase",
  color: "#4b5563",
  padding: "0.7rem 0.65rem",
  borderBottom: "1px solid " + brandLine,
  whiteSpace: "nowrap",
};

const bodyCell = {
  padding: "0.65rem",
  borderBottom: "1px solid " + brandLine,
  verticalAlign: "middle",
  fontSize: "14px",
};

const fieldStyle = {
  width: "100%",
  padding: "0.4rem 0.5rem",
  borderRadius: "6px",
  border: "1px solid " + brandLine,
  background: "white",
  fontSize: "13px",
  outline: "none",
};

export default function HabitTracker() {
  const auth = useAuth();
  const username = usernameFromUser(auth.user);
  const cacheKey = "habits:" + username;
  const cachedHabits = peekCache(cacheKey);

  const [habits, setHabits] = useState(
    cachedHabits === undefined ? [] : cachedHabits,
  );
  const [loading, setLoading] = useState(cachedHabits === undefined);
  const [ready, setReady] = useState(cachedHabits !== undefined);
  const [errorText, setErrorText] = useState("");
  const [weekOffset, setWeekOffset] = useState(0);
  const [draft, setDraft] = useState({
    name: "",
    cue: "",
    twoMinute: "",
    identity: "",
  });

  useEffect(() => {
    let cancelled = false;

    async function load() {
      try {
        const data = await apiRequest("/habits", {}, "Could not load habits");
        if (cancelled) {
          return;
        }

        const list = [];
        if (Array.isArray(data)) {
          for (let i = 0; i < data.length; i++) {
            const item = data[i];
            const checks = {};
            const savedChecks =
              item.checks === undefined || item.checks === null
                ? {}
                : item.checks;
            const checkKeys = Object.keys(savedChecks);
            for (let j = 0; j < checkKeys.length; j++) {
              const key = checkKeys[j];
              if (savedChecks[key]) {
                checks[key] = true;
              }
            }
            list.push({
              id: String(item.habitId),
              name:
                item.name === undefined || item.name === null
                  ? ""
                  : String(item.name),
              cue:
                item.cue === undefined || item.cue === null
                  ? ""
                  : String(item.cue),
              twoMinute:
                item.twoMinute === undefined || item.twoMinute === null
                  ? ""
                  : String(item.twoMinute),
              identity:
                item.identity === undefined || item.identity === null
                  ? ""
                  : String(item.identity),
              checks: checks,
            });
          }
        }

        list.sort(function (a, b) {
          return b.id.localeCompare(a.id, undefined, { numeric: true });
        });

        setHabits(list);
        setReady(true);
        setLoading(false);

        let owner = username;
        if (owner === undefined || owner === null || owner === "") {
          owner = "guest";
        }
        localStorage.removeItem("student-focus-habits:" + owner);
      } catch (err) {
        if (cancelled === false) {
          setLoading(false);
          setErrorText(errorMessage(err, "Could not load habits"));
        }
      }
    }

    load();
    return function () {
      cancelled = true;
    };
  }, [username]);

  useEffect(() => {
    if (ready) {
      putCache(cacheKey, habits);
    }
  }, [habits, cacheKey, ready]);

  function dateKey(date) {
    const month = String(date.getMonth() + 1).padStart(2, "0");
    const day = String(date.getDate()).padStart(2, "0");
    return date.getFullYear() + "-" + month + "-" + day;
  }

  function addDays(date, days) {
    const next = new Date(date);
    next.setDate(next.getDate() + days);
    return next;
  }

  function parseKey(key) {
    const parts = key.split("-");
    return new Date(
      Number(parts[0]),
      Number(parts[1]) - 1,
      Number(parts[2]),
    );
  }

  function streakCount(checks) {
    const today = new Date();
    today.setHours(0, 0, 0, 0);
    let cursor = new Date(today);
    if (checks[dateKey(cursor)] !== true) {
      cursor = addDays(cursor, -1);
    }
    let count = 0;
    while (checks[dateKey(cursor)] === true) {
      count = count + 1;
      cursor = addDays(cursor, -1);
    }
    return count;
  }

  function habitPoints(habit) {
    const dates = [];
    const keys = Object.keys(habit.checks);
    for (let i = 0; i < keys.length; i++) {
      if (habit.checks[keys[i]] === true) {
        dates.push(keys[i]);
      }
    }
    dates.sort();

    let points = 0;
    let streakDay = 0;
    let previous = "";
    for (let i = 0; i < dates.length; i++) {
      const key = dates[i];
      let continues = false;
      if (previous !== "") {
        if (dateKey(addDays(parseKey(previous), 1)) === key) {
          continues = true;
        }
      }
      if (continues) {
        streakDay = streakDay + 1;
      } else {
        streakDay = 1;
      }

      let dayPoints = 5;
      if (streakDay <= 10) {
        dayPoints = 1;
      } else if (streakDay <= 21) {
        dayPoints = 2;
      } else if (streakDay <= 40) {
        dayPoints = 3;
      }
      points = points + dayPoints;
      previous = key;
    }
    return points;
  }

  function needsComeback(checks) {
    let hasHistory = false;
    const keys = Object.keys(checks);
    for (let i = 0; i < keys.length; i++) {
      if (checks[keys[i]] === true) {
        hasHistory = true;
      }
    }
    if (hasHistory === false) {
      return false;
    }

    const today = new Date();
    today.setHours(0, 0, 0, 0);
    if (checks[dateKey(today)] === true) {
      return false;
    }
    if (checks[dateKey(addDays(today, -1))] === true) {
      return false;
    }
    return true;
  }

  function isComeback(checks, key) {
    if (checks[key] !== true) {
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

  async function addHabit() {
    const name = draft.name.trim();
    if (name === "") {
      return;
    }

    const habit = {
      id: String(Date.now()),
      name: name,
      cue: draft.cue.trim(),
      twoMinute: draft.twoMinute.trim(),
      identity: draft.identity.trim(),
      checks: {},
    };
    const previous = habits;
    setHabits([habit].concat(habits));
    setDraft({ name: "", cue: "", twoMinute: "", identity: "" });

    try {
      await apiRequest(
        "/habits",
        {
          method: "POST",
          body: JSON.stringify({
            habitId: habit.id,
            name: habit.name,
            cue: habit.cue,
            twoMinute: habit.twoMinute,
            identity: habit.identity,
            checks: habit.checks,
          }),
        },
        "Could not create habit",
      );
      setErrorText("");
    } catch (err) {
      setHabits(previous);
      setErrorText(errorMessage(err, "Could not create habit"));
    }
  }

  async function deleteHabit(id) {
    const previous = habits;
    const next = [];
    for (let i = 0; i < habits.length; i++) {
      if (habits[i].id !== id) {
        next.push(habits[i]);
      }
    }
    setHabits(next);

    try {
      await apiRequest(
        "/habits/" + encodeURIComponent(id),
        { method: "DELETE" },
        "Could not delete habit",
      );
      setErrorText("");
    } catch (err) {
      setHabits(previous);
      setErrorText(errorMessage(err, "Could not delete habit"));
    }
  }

  async function toggleDay(id, key) {
    let habit = null;
    for (let i = 0; i < habits.length; i++) {
      if (habits[i].id === id) {
        habit = habits[i];
      }
    }
    if (habit === null) {
      return;
    }

    const done = habit.checks[key] !== true;
    const previous = habits;
    const next = [];
    for (let i = 0; i < habits.length; i++) {
      const item = habits[i];
      if (item.id !== id) {
        next.push(item);
        continue;
      }
      const checks = Object.assign({}, item.checks);
      if (done) {
        checks[key] = true;
      } else {
        delete checks[key];
      }
      next.push(Object.assign({}, item, { checks: checks }));
    }
    setHabits(next);

    try {
      await apiRequest(
        "/habits/" + encodeURIComponent(id) + "/checks/" + key,
        { method: "PATCH", body: JSON.stringify({ done: done }) },
        "Could not save check-in",
      );
      setErrorText("");
    } catch (err) {
      setHabits(previous);
      setErrorText(errorMessage(err, "Could not save check-in"));
    }
  }

  const now = new Date();
  now.setHours(0, 0, 0, 0);
  const dayOfWeek = now.getDay();
  let mondayOffset = 1 - dayOfWeek;
  if (dayOfWeek === 0) {
    mondayOffset = -6;
  }
  const weekStart = addDays(now, mondayOffset + weekOffset * 7);
  const days = [];
  for (let i = 0; i < 7; i++) {
    days.push(addDays(weekStart, i));
  }
  const today = dateKey(now);

  let totalPoints = 0;
  let bestStreak = 0;
  let doneToday = 0;
  let comebacks = 0;
  for (let i = 0; i < habits.length; i++) {
    const habit = habits[i];
    totalPoints = totalPoints + habitPoints(habit);
    const streak = streakCount(habit.checks);
    if (streak > bestStreak) {
      bestStreak = streak;
    }
    if (habit.checks[today] === true) {
      doneToday = doneToday + 1;
    }
    const checkKeys = Object.keys(habit.checks);
    for (let j = 0; j < checkKeys.length; j++) {
      if (isComeback(habit.checks, checkKeys[j])) {
        comebacks = comebacks + 1;
      }
    }
  }

  let levelName = levels[0].name;
  let nextLevel = null;
  for (let i = 0; i < levels.length; i++) {
    if (bestStreak >= levels[i].min) {
      levelName = levels[i].name;
    }
    if (nextLevel === null && levels[i].min > bestStreak) {
      nextLevel = levels[i].min;
    }
  }
  const levelHint =
    nextLevel === null
      ? "Pro"
      : nextLevel - bestStreak + " days to next level";

  return (
    <Box background={pageBg}>
      {errorText !== "" && (
        <Box color="#b42318" fontSize="sm" marginBottom="0.75rem">
          {errorText}
        </Box>
      )}

      <Flex gap="0.75rem" wrap="wrap" marginBottom="0.9rem">
        <Box
          flex="1"
          minWidth="140px"
          background="white"
          border={"1px solid " + brandLine}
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
            Identity level
          </Box>
          <Box fontSize="xl" fontWeight="800" color={brand} lineHeight="1.2">
            {levelName}
          </Box>
          <Box fontSize="12px" color="#6b7280">
            Longest streak
          </Box>
        </Box>

        <Box
          flex="1"
          minWidth="140px"
          background="white"
          border={"1px solid " + brandLine}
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
            Points
          </Box>
          <Box fontSize="xl" fontWeight="800" color={brand} lineHeight="1.2">
            {totalPoints}
          </Box>
          <Box fontSize="12px" color="#6b7280">
            {levelHint}
          </Box>
        </Box>

        <Box
          flex="1"
          minWidth="140px"
          background="white"
          border={"1px solid " + brandLine}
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
            Today
          </Box>
          <Box fontSize="xl" fontWeight="800" color={brand} lineHeight="1.2">
            {doneToday}/{habits.length}
          </Box>
          <Box fontSize="12px" color="#6b7280">
            1% better
          </Box>
        </Box>

        <Box
          flex="1"
          minWidth="140px"
          background="white"
          border={"1px solid " + brandLine}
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
            Best streak
          </Box>
          <Box fontSize="xl" fontWeight="800" color={brand} lineHeight="1.2">
            {bestStreak}
          </Box>
          <Box fontSize="12px" color="#6b7280">
            {comebacks} comebacks
          </Box>
        </Box>
      </Flex>

      <Box
        background="white"
        border={"1px solid " + brandLine}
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
          <Box flex="1" minWidth="160px">
            <Box fontSize="11px" color="#6b7280" marginBottom="0.2rem">
              Habit
            </Box>
            <Input
              style={fieldStyle}
              value={draft.name}
              placeholder="Read 10 pages"
              onChange={function (event) {
                setDraft({
                  name: event.target.value,
                  cue: draft.cue,
                  twoMinute: draft.twoMinute,
                  identity: draft.identity,
                });
              }}
              onKeyDown={function (event) {
                if (event.key === "Enter") {
                  addHabit();
                }
              }}
            />
          </Box>

          <Box flex="1" minWidth="160px">
            <Box fontSize="11px" color="#6b7280" marginBottom="0.2rem">
              Cue - obvious
            </Box>
            <Input
              style={fieldStyle}
              value={draft.cue}
              placeholder="After I sit at my desk"
              onChange={function (event) {
                setDraft({
                  name: draft.name,
                  cue: event.target.value,
                  twoMinute: draft.twoMinute,
                  identity: draft.identity,
                });
              }}
              onKeyDown={function (event) {
                if (event.key === "Enter") {
                  addHabit();
                }
              }}
            />
          </Box>

          <Box flex="1" minWidth="160px">
            <Box fontSize="11px" color="#6b7280" marginBottom="0.2rem">
              2 minutes - easy
            </Box>
            <Input
              style={fieldStyle}
              value={draft.twoMinute}
              placeholder="Open the book"
              onChange={function (event) {
                setDraft({
                  name: draft.name,
                  cue: draft.cue,
                  twoMinute: event.target.value,
                  identity: draft.identity,
                });
              }}
              onKeyDown={function (event) {
                if (event.key === "Enter") {
                  addHabit();
                }
              }}
            />
          </Box>

          <Box flex="1" minWidth="160px">
            <Box fontSize="11px" color="#6b7280" marginBottom="0.2rem">
              I am someone who
            </Box>
            <Input
              style={fieldStyle}
              value={draft.identity}
              placeholder="reads every day"
              onChange={function (event) {
                setDraft({
                  name: draft.name,
                  cue: draft.cue,
                  twoMinute: draft.twoMinute,
                  identity: event.target.value,
                });
              }}
              onKeyDown={function (event) {
                if (event.key === "Enter") {
                  addHabit();
                }
              }}
            />
          </Box>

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
          onClick={function () {
            setWeekOffset(weekOffset - 1);
          }}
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
          onClick={function () {
            setWeekOffset(weekOffset + 1);
          }}
        >
          Next week
        </Button>
      </Flex>

      <Box
        background="white"
        border={"1px solid " + brandLine}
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
              {days.map(function (day) {
                const key = dateKey(day);
                return (
                  <Table.ColumnHeader
                    key={key}
                    style={Object.assign({}, headerCell, {
                      textAlign: "center",
                      background: key === today ? "#fed7aa" : undefined,
                    })}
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
                style={Object.assign({}, headerCell, { textAlign: "center" })}
              >
                Streak
              </Table.ColumnHeader>
              <Table.ColumnHeader
                style={Object.assign({}, headerCell, { textAlign: "center" })}
              >
                Pts
              </Table.ColumnHeader>
              <Table.ColumnHeader
                style={Object.assign({}, headerCell, { width: "40px" })}
              />
            </Table.Row>
          </Table.Header>
          <Table.Body>
            {habits.length === 0 ? (
              <Table.Row>
                <Table.Cell
                  colSpan={13}
                  style={Object.assign({}, bodyCell, {
                    textAlign: "center",
                    color: "#9ca3af",
                  })}
                >
                  {loading
                    ? "Loading habits..."
                    : "Add a small habit you can finish in two minutes."}
                </Table.Cell>
              </Table.Row>
            ) : (
              habits.map(function (habit) {
                const streak = streakCount(habit.checks);
                const warn = needsComeback(habit.checks);
                return (
                  <Table.Row key={habit.id}>
                    <Table.Cell style={bodyCell}>
                      <Box fontWeight="700" color="#1f2937">
                        {habit.name}
                      </Box>
                      {warn && (
                        <Box
                          fontSize="11px"
                          color={brand}
                          marginTop="0.2rem"
                        >
                          Never miss twice. Do the 2-minute version.
                        </Box>
                      )}
                    </Table.Cell>
                    <Table.Cell
                      style={Object.assign({}, bodyCell, {
                        color: "#4b5563",
                      })}
                    >
                      {habit.cue === "" ? "-" : habit.cue}
                    </Table.Cell>
                    <Table.Cell
                      style={Object.assign({}, bodyCell, {
                        color: "#4b5563",
                      })}
                    >
                      {habit.twoMinute === "" ? "-" : habit.twoMinute}
                    </Table.Cell>
                    <Table.Cell
                      style={Object.assign({}, bodyCell, {
                        color: "#4b5563",
                      })}
                    >
                      {habit.identity === ""
                        ? "-"
                        : "I am someone who " + habit.identity}
                    </Table.Cell>

                    {days.map(function (day) {
                      const key = dateKey(day);
                      const done = habit.checks[key] === true;
                      const missed = done === false && key < today;
                      let border = brandLine;
                      let background = "white";
                      let text = "";
                      if (done) {
                        border = "#16a34a";
                        background = "#16a34a";
                        text = "\u2713";
                      } else if (missed) {
                        border = "#dc2626";
                        background = "#dc2626";
                        text = "x";
                      }

                      return (
                        <Table.Cell
                          key={key}
                          style={Object.assign({}, bodyCell, {
                            textAlign: "center",
                            background:
                              key === today ? "#fff7ed" : undefined,
                          })}
                        >
                          <Button
                            variant="plain"
                            width="28px"
                            height="28px"
                            minWidth="28px"
                            padding="0"
                            borderRadius="999px"
                            border={"1.5px solid " + border}
                            background={background}
                            color="white"
                            fontWeight="700"
                            fontSize="14px"
                            lineHeight="1"
                            display="inline-flex"
                            alignItems="center"
                            justifyContent="center"
                            aria-label={habit.name + " on " + key}
                            aria-pressed={done}
                            onClick={function () {
                              toggleDay(habit.id, key);
                            }}
                          >
                            {text}
                          </Button>
                        </Table.Cell>
                      );
                    })}

                    <Table.Cell
                      style={Object.assign({}, bodyCell, {
                        textAlign: "center",
                        fontWeight: 700,
                        color: brand,
                      })}
                    >
                      {streak}
                    </Table.Cell>
                    <Table.Cell
                      style={Object.assign({}, bodyCell, {
                        textAlign: "center",
                        fontWeight: 700,
                      })}
                    >
                      {habitPoints(habit)}
                    </Table.Cell>
                    <Table.Cell
                      style={Object.assign({}, bodyCell, {
                        textAlign: "center",
                      })}
                    >
                      <Button
                        variant="plain"
                        minWidth="auto"
                        height="auto"
                        padding="0"
                        fontSize="lg"
                        lineHeight="1"
                        color="#9ca3af"
                        aria-label="Delete habit"
                        onClick={function () {
                          deleteHabit(habit.id);
                        }}
                      >
                        x
                      </Button>
                    </Table.Cell>
                  </Table.Row>
                );
              })
            )}
          </Table.Body>
        </Table.Root>
      </Box>
    </Box>
  );
}
