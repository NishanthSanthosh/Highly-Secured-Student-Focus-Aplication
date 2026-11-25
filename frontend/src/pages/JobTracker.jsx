import { useEffect, useRef, useState } from "react";
import {
  Box,
  Button,
  Flex,
  Input,
  Link,
  Select,
  Table,
  createListCollection,
} from "@chakra-ui/react";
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

const jobStatuses = [
  { id: "saved", label: "Saved" },
  { id: "applied", label: "Applied" },
  { id: "interview", label: "Interview" },
  { id: "offer", label: "Offer" },
  { id: "rejected", label: "Rejected" },
];

const jobStatusOptions = createListCollection({
  items: jobStatuses.map((status) => ({
    label: status.label,
    value: status.id,
  })),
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
  return `student-focus-jobs:${owner}`;
}

function currentUsername(user) {
  return usernameFromUser(user);
}

function jobFromStorage(job) {
  let status = "saved";
  for (const item of jobStatuses) {
    if (item.id === job.status) {
      status = job.status;
    }
  }
  return {
    id: String(job.id),
    company: textOrBlank(job.company),
    role: textOrBlank(job.role),
    link: textOrBlank(job.link),
    status,
  };
}

// Jobs saved in the browser before the backend existed.
function loadLegacyJobs(username) {
  const raw = localStorage.getItem(storageKey(username));
  if (raw === null) {
    return [];
  }
  if (raw === "") {
    return [];
  }
  try {
    const list = JSON.parse(raw);
    if (Array.isArray(list) === false) {
      return [];
    }
    const jobs = [];
    for (const job of list) {
      jobs.push(jobFromStorage(job));
    }
    return jobs;
  } catch {
    return [];
  }
}

function clearLegacyJobs(username) {
  localStorage.removeItem(storageKey(username));
}

function jobFromApi(job) {
  return jobFromStorage({ ...job, id: job.jobId });
}

function jobBody(job) {
  return {
    company: job.company,
    role: job.role,
    link: job.link,
    status: job.status,
  };
}

async function apiGetJobs() {
  const data = await apiRequest("/jobs", {}, "Could not load jobs");
  if (Array.isArray(data) === false) {
    return [];
  }
  return data.map(jobFromApi).sort((a, b) => jobNumber(b) - jobNumber(a));
}

function apiCreateJob(job) {
  return apiRequest(
    "/jobs",
    {
      method: "POST",
      body: JSON.stringify({ jobId: job.id, ...jobBody(job) }),
    },
    "Could not save job",
  );
}

function apiUpdateJob(job) {
  return apiRequest(
    `/jobs/${encodeURIComponent(job.id)}`,
    { method: "PATCH", body: JSON.stringify(jobBody(job)) },
    "Could not save job",
  );
}

function apiDeleteJob(id) {
  return apiRequest(
    `/jobs/${encodeURIComponent(id)}`,
    { method: "DELETE" },
    "Could not delete job",
  );
}

function isBlankJob(job) {
  return job.company.trim() === "" && job.role.trim() === "";
}

function sameJob(a, b) {
  return (
    a.company === b.company &&
    a.role === b.role &&
    a.link === b.link &&
    a.status === b.status
  );
}

// Newest first: ids look like "job-12" and new jobs are added to the top.
function jobNumber(job) {
  const match = String(job.id).match(/(\d+)$/);
  if (match === null) {
    return 0;
  }
  return Number(match[1]);
}

function nextJobId(list) {
  let biggestId = 0;
  for (const job of list) {
    const match = String(job.id).match(/^job-(\d+)$/);
    if (match !== null) {
      biggestId = Math.max(biggestId, Number(match[1]));
    }
  }
  return `job-${biggestId + 1}`;
}

const inlineInputStyle = {
  width: "100%",
  padding: "0.35rem 0.45rem",
  borderRadius: "6px",
  border: `1px solid ${brand}`,
  background: "white",
  fontSize: "14px",
  outline: "none",
};

const headerCell = {
  textAlign: "left",
  fontSize: "12px",
  fontWeight: 700,
  letterSpacing: "0.04em",
  textTransform: "uppercase",
  color: "#4b5563",
  padding: "0.75rem 0.85rem",
  borderBottom: `1px solid ${brandLine}`,
};

const bodyCell = {
  padding: "0.7rem 0.85rem",
  borderBottom: `1px solid ${brandLine}`,
  verticalAlign: "middle",
};

function cellFontWeight(field) {
  if (field === "company") {
    return "600";
  }
  return "500";
}

function cellColor(value) {
  if (value === "") {
    return "#9ca3af";
  }
  return "#1f2937";
}

function cellText(value, placeholder) {
  if (value === "") {
    return placeholder;
  }
  return value;
}

function linkHref(value) {
  if (value.startsWith("http")) {
    return value;
  }
  return `https://${value}`;
}

export default function JobTracker() {
  const auth = useAuth();
  const username = currentUsername(auth.user);
  const cacheKey = `jobs:${username}`;
  // Jobs seen on an earlier visit show straight away while fresh ones load.
  const cached = peekCache(cacheKey);
  const [jobs, setJobs] = useState(() => (cached === undefined ? [] : cached.jobs));
  const [loading, setLoading] = useState(cached === undefined);
  const [errorText, setErrorText] = useState("");
  const [editingId, setEditingId] = useState("");
  const [editingField, setEditingField] = useState("");
  const [editValue, setEditValue] = useState("");
  const editDraftRef = useRef({ id: "", field: "", value: "" });
  const keepBlankRowRef = useRef(false);
  // Always the latest list, so saves never work from a stale copy.
  const jobsRef = useRef(cached === undefined ? [] : cached.jobs);
  // What the server is known to have, by job id.
  const syncedRef = useRef(new Map(cached === undefined ? [] : cached.synced));
  // True when the page started from the cache rather than an empty list.
  const startedFromCacheRef = useRef(cached !== undefined);
  // True once the list on screen reflects the server (fetched or cached).
  const haveServerDataRef = useRef(cached !== undefined);
  // True once the student has changed anything on this visit.
  const touchedRef = useRef(false);
  const saveChainRef = useRef(Promise.resolve());
  const legacyPendingRef = useRef(false);

  // Keeps the cached copy in step with the list and with what the server has.
  function remember() {
    if (haveServerDataRef.current) {
      putCache(cacheKey, {
        jobs: jobsRef.current,
        synced: [...syncedRef.current],
      });
    }
  }

  function applyJobs(nextList, fromServer = false) {
    if (fromServer === false) {
      touchedRef.current = true;
    }
    jobsRef.current = nextList;
    setJobs(nextList);
    remember();
  }

  // Brings the server in line with the list on screen: creates new jobs,
  // saves changed ones and deletes removed ones. Rows with no company and no
  // role yet are only on screen until the student fills one in. If a request
  // fails the job stays unsaved and is retried on the next change.
  function syncJobs() {
    writeStarted();
    saveChainRef.current = saveChainRef.current
      .then(async () => {
        const synced = syncedRef.current;
        const current = jobsRef.current;

        for (const job of current) {
          const known = synced.get(job.id);
          if (known === undefined) {
            if (isBlankJob(job)) {
              continue;
            }
            try {
              await apiCreateJob(job);
            } catch (err) {
              if (err.status !== 409) {
                throw err;
              }
              await apiUpdateJob(job);
            }
            synced.set(job.id, job);
          } else if (sameJob(known, job) === false) {
            await apiUpdateJob(job);
            synced.set(job.id, job);
          }
        }

        for (const id of [...synced.keys()]) {
          if (current.some((job) => job.id === id) === false) {
            try {
              await apiDeleteJob(id);
            } catch (err) {
              // Already gone on the server, which is what we wanted.
              if (err.status !== 404) {
                throw err;
              }
            }
            synced.delete(id);
          }
        }

        if (legacyPendingRef.current) {
          legacyPendingRef.current = false;
          clearLegacyJobs(username);
        }
        setErrorText("");
        remember();
      })
      .catch((err) => {
        setErrorText(errorMessage(err, "Could not save changes"));
      })
      .finally(writeFinished);
  }

  useEffect(() => {
    let cancelled = false;

    async function load() {
      try {
        const saved = await apiGetJobs();
        if (cancelled) {
          return;
        }
        if (startedFromCacheRef.current) {
          // The cached list is already on screen (and its legacy jobs were
          // handled on the first visit). Swap in the server's list unless
          // the student has changed something that is not saved yet.
          if (touchedRef.current === false && hasPendingWrites() === false) {
            syncedRef.current = new Map(saved.map((job) => [job.id, job]));
            applyJobs(saved, true);
          }
          haveServerDataRef.current = true;
          setLoading(false);
          return;
        }

        for (const job of saved) {
          syncedRef.current.set(job.id, job);
        }

        // Jobs that were only stored in this browser move up to the server.
        const savedIds = new Set(saved.map((job) => job.id));
        const legacy = loadLegacyJobs(username).filter(
          (job) => savedIds.has(job.id) === false && isBlankJob(job) === false,
        );
        applyJobs([...legacy, ...jobsRef.current, ...saved], true);
        haveServerDataRef.current = true;
        remember();
        setLoading(false);
        legacyPendingRef.current = true;
        syncJobs();
      } catch (err) {
        if (cancelled === false) {
          setLoading(false);
          setErrorText(errorMessage(err, "Could not load jobs"));
        }
      }
    }

    load();
    return () => {
      cancelled = true;
    };
  }, [username]);

  function updateJobs(nextList) {
    applyJobs(nextList);
    syncJobs();
  }

  function updateJob(jobId, fields) {
    const nextList = [];
    for (const job of jobsRef.current) {
      if (job.id === jobId) {
        nextList.push({ ...job, ...fields });
      } else {
        nextList.push(job);
      }
    }
    updateJobs(nextList);
  }

  function commitEdit(id, field, value) {
    if (id === "") {
      return;
    }
    updateJob(id, { [field]: value.trim() });
  }

  function removeIfBlank(id) {
    const current = jobsRef.current;
    const job = current.find((item) => item.id === id);
    if (job === undefined) {
      return;
    }
    if (isBlankJob(job) === false) {
      return;
    }
    updateJobs(current.filter((item) => item.id !== id));
  }

  function closeEdit() {
    editDraftRef.current = { id: "", field: "", value: "" };
    setEditingId("");
    setEditingField("");
    setEditValue("");
  }

  function startEdit(job, field) {
    const previous = editDraftRef.current;
    if (previous.id !== "") {
      let sameCell = false;
      if (previous.id === job.id) {
        if (previous.field === field) {
          sameCell = true;
        }
      }
      if (sameCell === false) {
        commitEdit(previous.id, previous.field, previous.value);
      }
    }
    const value = textOrBlank(job[field]);
    editDraftRef.current = { id: job.id, field, value };
    setEditingId(job.id);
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
    if (draft.id !== "") {
      removeIfBlank(draft.id);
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
        const clickedInsideRow = keepBlankRowRef.current;
        keepBlankRowRef.current = false;
        commitEdit(id, field, draft.value);
        closeEdit();
        const isNameField = field === "company";
        const isRoleField = field === "role";
        if (clickedInsideRow === false) {
          if (isNameField === true) {
            removeIfBlank(id);
          }
          if (isRoleField === true) {
            removeIfBlank(id);
          }
        }
      }
    }
  }

  function keepBlankRow() {
    keepBlankRowRef.current = true;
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

  function addJob() {
    const job = {
      id: nextJobId(jobsRef.current),
      company: "",
      role: "",
      link: "",
      status: "saved",
    };
    updateJobs([job, ...jobsRef.current]);
    startEdit(job, "company");
  }

  function deleteJob(jobId) {
    updateJobs(jobsRef.current.filter((job) => job.id !== jobId));
  }

  function renderStatusSelect(job) {
    return (
      <Select.Root
        collection={jobStatusOptions}
        value={[job.status]}
        onValueChange={(details) => {
          const nextStatus = details.value[0];
          if (nextStatus === undefined) {
            return;
          }
          if (nextStatus === "") {
            return;
          }
          updateJob(job.id, { status: nextStatus });
        }}
        width="100%"
      >
        <Select.HiddenSelect />
        <Select.Control>
          <Select.Trigger
            aria-label="Job status"
            width="100%"
            padding="0.35rem 0.45rem"
            borderRadius="6px"
            border={`1px solid ${brandLine}`}
            background="white"
            color="#1f2937"
            fontSize="13px"
          >
            <Select.ValueText />
          </Select.Trigger>
        </Select.Control>
        <Select.Positioner>
          <Select.Content>
            {jobStatusOptions.items.map((item) => (
              <Select.Item item={item} key={item.value}>
                <Select.ItemText>{item.label}</Select.ItemText>
              </Select.Item>
            ))}
          </Select.Content>
        </Select.Positioner>
      </Select.Root>
    );
  }

  function renderJobRows() {
    if (jobs.length === 0) {
      return (
        <Table.Row>
          <Table.Cell
            colSpan={5}
            style={{
              ...bodyCell,
              textAlign: "center",
              color: "#9ca3af",
              fontSize: "14px",
            }}
          >
            {loading ? "Loading jobs..." : "No jobs yet. Click Add job."}
          </Table.Cell>
        </Table.Row>
      );
    }

    const rows = [];
    for (const job of jobs) {
      rows.push(
        <Table.Row key={job.id}>
          <Table.Cell style={bodyCell}>
            {renderCell(job, "company", "Company")}
          </Table.Cell>
          <Table.Cell style={bodyCell}>
            {renderCell(job, "role", "Role")}
          </Table.Cell>
          <Table.Cell style={bodyCell}>
            {renderCell(job, "link", "Add link")}
          </Table.Cell>
          <Table.Cell style={bodyCell}>{renderStatusSelect(job)}</Table.Cell>
          <Table.Cell style={{ ...bodyCell, textAlign: "center" }}>
            <Button
              variant="plain"
              minWidth="auto"
              height="auto"
              padding="0"
              fontSize="lg"
              lineHeight="1"
              color="#9ca3af"
              aria-label="Delete job"
              onClick={() => deleteJob(job.id)}
            >
              x
            </Button>
          </Table.Cell>
        </Table.Row>,
      );
    }
    return rows;
  }

  function renderCell(job, field, placeholder) {
    let isEditing = false;
    if (editingId === job.id) {
      if (editingField === field) {
        isEditing = true;
      }
    }
    if (isEditing === true) {
      return (
        <Input
          style={inlineInputStyle}
          value={editValue}
          placeholder={placeholder}
          autoFocus
          onChange={(event) => handleEditChange(event.target.value)}
          onBlur={() => handleFieldBlur(job.id, field)}
          onKeyDown={handleEditKeyDown}
          onMouseDown={keepBlankRow}
        />
      );
    }

    const value = textOrBlank(job[field]);
    if (field === "link") {
      if (value === "") {
        return (
          <Box
            fontSize="sm"
            fontWeight={cellFontWeight(field)}
            color={cellColor(value)}
            cursor="text"
            borderRadius="6px"
            padding="0.2rem 0.15rem"
            _hover={{ background: brandSoft }}
            onMouseDown={keepBlankRow}
            onClick={() => startEdit(job, field)}
          >
            {cellText(value, placeholder)}
          </Box>
        );
      }
      return (
        <Link
          href={linkHref(value)}
          target="_blank"
          rel="noreferrer"
          color={brand}
          fontSize="sm"
          overflow="hidden"
          textOverflow="ellipsis"
          whiteSpace="nowrap"
          display="block"
          maxWidth="220px"
          onMouseDown={keepBlankRow}
          onDoubleClick={() => startEdit(job, field)}
        >
          {value}
        </Link>
      );
    }

    return (
      <Box
        fontSize="sm"
        fontWeight={cellFontWeight(field)}
        color={cellColor(value)}
        cursor="text"
        borderRadius="6px"
        padding="0.2rem 0.15rem"
        _hover={{ background: brandSoft }}
        onMouseDown={keepBlankRow}
        onClick={() => startEdit(job, field)}
      >
        {cellText(value, placeholder)}
      </Box>
    );
  }

  return (
    <Box background={pageBg}>
      {errorText === "" ? null : (
        <Box color="#b42318" fontSize="sm" marginBottom="0.75rem">
          {errorText}
        </Box>
      )}
      <Flex align="center" justify="space-between" marginBottom="0.85rem">
        <Box fontSize="sm" color="#6b7280">
          Click a cell to edit. Change status in the dropdown.
        </Box>
        <Button
          variant="plain"
          padding="0.45rem 0.8rem"
          border={`1.5px dashed ${brand}`}
          borderRadius="8px"
          background="transparent"
          color={brand}
          fontSize="sm"
          fontWeight="700"
          _hover={{ background: brandSoft }}
          onClick={addJob}
        >
          + Add job
        </Button>
      </Flex>

      <Box
        background="white"
        border={`1px solid ${brandLine}`}
        borderRadius="10px"
        overflowX="auto"
      >
        <Table.Root width="100%" style={{ borderCollapse: "collapse" }}>
          <Table.Header background={brandSoft}>
            <Table.Row>
              <Table.ColumnHeader style={headerCell}>
                Company
              </Table.ColumnHeader>
              <Table.ColumnHeader style={headerCell}>Role</Table.ColumnHeader>
              <Table.ColumnHeader style={headerCell}>Link</Table.ColumnHeader>
              <Table.ColumnHeader style={{ ...headerCell, width: "150px" }}>
                Status
              </Table.ColumnHeader>
              <Table.ColumnHeader style={{ ...headerCell, width: "48px" }} />
            </Table.Row>
          </Table.Header>
          <Table.Body>{renderJobRows()}</Table.Body>
        </Table.Root>
      </Box>
    </Box>
  );
}
