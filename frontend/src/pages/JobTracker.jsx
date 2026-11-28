import { useEffect, useState } from "react";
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
import { peekCache, putCache } from "@/api/cache";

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
  items: jobStatuses.map(function (status) {
    return { label: status.label, value: status.id };
  }),
});

function textOrBlank(value) {
  if (value === undefined || value === null) {
    return "";
  }
  return String(value);
}

function jobFromApi(job) {
  let status = "saved";
  for (let i = 0; i < jobStatuses.length; i++) {
    if (jobStatuses[i].id === job.status) {
      status = job.status;
    }
  }
  return {
    id: String(job.jobId),
    company: textOrBlank(job.company),
    role: textOrBlank(job.role),
    link: textOrBlank(job.link),
    status: status,
  };
}

async function apiGetJobs() {
  const data = await apiRequest("/jobs", {}, "Could not load jobs");
  if (Array.isArray(data) === false) {
    return [];
  }
  const list = [];
  for (let i = 0; i < data.length; i++) {
    list.push(jobFromApi(data[i]));
  }
  return list;
}

function apiCreateJob(job) {
  return apiRequest(
    "/jobs",
    {
      method: "POST",
      body: JSON.stringify({
        jobId: job.id,
        company: job.company,
        role: job.role,
        link: job.link,
        status: job.status,
      }),
    },
    "Could not save job",
  );
}

function apiUpdateJob(job) {
  return apiRequest(
    "/jobs/" + encodeURIComponent(job.id),
    {
      method: "PATCH",
      body: JSON.stringify({
        company: job.company,
        role: job.role,
        link: job.link,
        status: job.status,
      }),
    },
    "Could not save job",
  );
}

function apiDeleteJob(id) {
  return apiRequest(
    "/jobs/" + encodeURIComponent(id),
    { method: "DELETE" },
    "Could not delete job",
  );
}

function isBlankJob(job) {
  return job.company.trim() === "" && job.role.trim() === "";
}

function nextJobId(list) {
  let biggestId = 0;
  for (let i = 0; i < list.length; i++) {
    const match = String(list[i].id).match(/^job-(\d+)$/);
    if (match !== null) {
      const num = Number(match[1]);
      if (num > biggestId) {
        biggestId = num;
      }
    }
  }
  return "job-" + (biggestId + 1);
}

const inlineInputStyle = {
  width: "100%",
  padding: "0.35rem 0.45rem",
  borderRadius: "6px",
  border: "1px solid " + brand,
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
  borderBottom: "1px solid " + brandLine,
};

const bodyCell = {
  padding: "0.7rem 0.85rem",
  borderBottom: "1px solid " + brandLine,
  verticalAlign: "middle",
};

function linkHref(value) {
  if (value.startsWith("http")) {
    return value;
  }
  return "https://" + value;
}

export default function JobTracker() {
  const auth = useAuth();
  const username = usernameFromUser(auth.user);
  const cacheKey = "jobs:" + username;
  const cached = peekCache(cacheKey);

  const [jobs, setJobs] = useState(cached === undefined ? [] : cached.jobs);
  const [savedIds, setSavedIds] = useState(
    cached === undefined || cached.savedIds === undefined ? {} : cached.savedIds,
  );
  const [loading, setLoading] = useState(cached === undefined);
  const [ready, setReady] = useState(cached !== undefined);
  const [errorText, setErrorText] = useState("");
  const [editingId, setEditingId] = useState("");
  const [editingField, setEditingField] = useState("");
  const [editValue, setEditValue] = useState("");

  useEffect(() => {
    let cancelled = false;

    async function load() {
      try {
        const saved = await apiGetJobs();
        if (cancelled) {
          return;
        }
        const ids = {};
        for (let i = 0; i < saved.length; i++) {
          ids[saved[i].id] = true;
        }
        setJobs(saved);
        setSavedIds(ids);
        setReady(true);
        setLoading(false);
      } catch (err) {
        if (cancelled === false) {
          setLoading(false);
          setErrorText(errorMessage(err, "Could not load jobs"));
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
      putCache(cacheKey, { jobs: jobs, savedIds: savedIds });
    }
  }, [jobs, savedIds, cacheKey, ready]);

  async function saveJob(job, nextSavedIds) {
    if (isBlankJob(job)) {
      return nextSavedIds;
    }
    if (nextSavedIds[job.id] === true) {
      await apiUpdateJob(job);
      return nextSavedIds;
    }
    await apiCreateJob(job);
    const updated = Object.assign({}, nextSavedIds);
    updated[job.id] = true;
    return updated;
  }

  async function commitEdit(id, field, value) {
    if (id === "") {
      return;
    }

    let job = null;
    for (let i = 0; i < jobs.length; i++) {
      if (jobs[i].id === id) {
        job = jobs[i];
      }
    }
    if (job === null) {
      return;
    }

    const updatedJob = Object.assign({}, job);
    updatedJob[field] = value.trim();

    const previousJobs = jobs;
    const previousSaved = savedIds;
    const nextJobs = [];
    for (let i = 0; i < jobs.length; i++) {
      if (jobs[i].id === id) {
        nextJobs.push(updatedJob);
      } else {
        nextJobs.push(jobs[i]);
      }
    }
    setJobs(nextJobs);

    if (isBlankJob(updatedJob)) {
      return;
    }

    try {
      const nextSaved = await saveJob(updatedJob, savedIds);
      setSavedIds(nextSaved);
      setErrorText("");
    } catch (err) {
      setJobs(previousJobs);
      setSavedIds(previousSaved);
      setErrorText(errorMessage(err, "Could not save job"));
    }
  }

  async function changeStatus(id, status) {
    let job = null;
    for (let i = 0; i < jobs.length; i++) {
      if (jobs[i].id === id) {
        job = jobs[i];
      }
    }
    if (job === null) {
      return;
    }

    const updatedJob = Object.assign({}, job, { status: status });
    const previousJobs = jobs;
    const previousSaved = savedIds;
    const nextJobs = [];
    for (let i = 0; i < jobs.length; i++) {
      if (jobs[i].id === id) {
        nextJobs.push(updatedJob);
      } else {
        nextJobs.push(jobs[i]);
      }
    }
    setJobs(nextJobs);

    if (isBlankJob(updatedJob)) {
      return;
    }

    try {
      const nextSaved = await saveJob(updatedJob, savedIds);
      setSavedIds(nextSaved);
      setErrorText("");
    } catch (err) {
      setJobs(previousJobs);
      setSavedIds(previousSaved);
      setErrorText(errorMessage(err, "Could not save job"));
    }
  }

  function closeEdit() {
    setEditingId("");
    setEditingField("");
    setEditValue("");
  }

  function startEdit(job, field) {
    if (editingId !== "" && (editingId !== job.id || editingField !== field)) {
      commitEdit(editingId, editingField, editValue);
    }
    setEditingId(job.id);
    setEditingField(field);
    setEditValue(textOrBlank(job[field]));
  }

  function finishEdit() {
    const id = editingId;
    const field = editingField;
    const value = editValue;
    closeEdit();
    commitEdit(id, field, value);
  }

  function addJob() {
    const job = {
      id: nextJobId(jobs),
      company: "",
      role: "",
      link: "",
      status: "saved",
    };
    setJobs([job].concat(jobs));
    setEditingId(job.id);
    setEditingField("company");
    setEditValue("");
  }

  async function deleteJob(jobId) {
    const previousJobs = jobs;
    const previousSaved = savedIds;
    const nextJobs = [];
    for (let i = 0; i < jobs.length; i++) {
      if (jobs[i].id !== jobId) {
        nextJobs.push(jobs[i]);
      }
    }
    setJobs(nextJobs);

    if (savedIds[jobId] !== true) {
      return;
    }

    const nextSaved = Object.assign({}, savedIds);
    delete nextSaved[jobId];
    setSavedIds(nextSaved);

    try {
      await apiDeleteJob(jobId);
      setErrorText("");
    } catch (err) {
      setJobs(previousJobs);
      setSavedIds(previousSaved);
      setErrorText(errorMessage(err, "Could not delete job"));
    }
  }

  function renderStatusSelect(job) {
    return (
      <Select.Root
        collection={jobStatusOptions}
        value={[job.status]}
        onValueChange={function (details) {
          const nextStatus = details.value[0];
          if (nextStatus === undefined || nextStatus === "") {
            return;
          }
          changeStatus(job.id, nextStatus);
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
            border={"1px solid " + brandLine}
            background="white"
            color="#1f2937"
            fontSize="13px"
          >
            <Select.ValueText />
          </Select.Trigger>
        </Select.Control>
        <Select.Positioner>
          <Select.Content>
            {jobStatusOptions.items.map(function (item) {
              return (
                <Select.Item item={item} key={item.value}>
                  <Select.ItemText>{item.label}</Select.ItemText>
                </Select.Item>
              );
            })}
          </Select.Content>
        </Select.Positioner>
      </Select.Root>
    );
  }

  function renderCell(job, field, placeholder) {
    const isEditing = editingId === job.id && editingField === field;
    if (isEditing) {
      return (
        <Input
          style={inlineInputStyle}
          value={editValue}
          placeholder={placeholder}
          autoFocus
          onChange={function (event) {
            setEditValue(event.target.value);
          }}
          onBlur={finishEdit}
          onKeyDown={function (event) {
            if (event.key === "Enter") {
              event.preventDefault();
              finishEdit();
            }
            if (event.key === "Escape") {
              event.preventDefault();
              closeEdit();
            }
          }}
        />
      );
    }

    const value = textOrBlank(job[field]);
    if (field === "link" && value !== "") {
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
          onDoubleClick={function () {
            startEdit(job, field);
          }}
        >
          {value}
        </Link>
      );
    }

    let color = "#1f2937";
    let text = value;
    if (value === "") {
      color = "#9ca3af";
      text = placeholder;
    }

    return (
      <Box
        fontSize="sm"
        fontWeight={field === "company" ? "600" : "500"}
        color={color}
        cursor="text"
        borderRadius="6px"
        padding="0.2rem 0.15rem"
        _hover={{ background: brandSoft }}
        onClick={function () {
          startEdit(job, field);
        }}
      >
        {text}
      </Box>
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
    for (let i = 0; i < jobs.length; i++) {
      const job = jobs[i];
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
              onClick={function () {
                deleteJob(job.id);
              }}
            >
              x
            </Button>
          </Table.Cell>
        </Table.Row>,
      );
    }
    return rows;
  }

  return (
    <Box background={pageBg}>
      {errorText === "" ? null : (
        <Box color="#b42318" fontSize="sm" marginBottom="0.75rem">
          {errorText}
        </Box>
      )}
      <Flex align="center" justify="flex-end" marginBottom="0.85rem">
        <Button
          variant="plain"
          padding="0.45rem 0.8rem"
          border={"1.5px dashed " + brand}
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
        border={"1px solid " + brandLine}
        borderRadius="10px"
        overflowX="auto"
      >
        <Table.Root width="100%" style={{ borderCollapse: "collapse" }}>
          <Table.Header background={brandSoft}>
            <Table.Row>
              <Table.ColumnHeader style={headerCell}>Company</Table.ColumnHeader>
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
