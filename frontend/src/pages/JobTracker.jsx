import { useRef, useState } from "react";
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
import keycloak from "@/auth/keycloak";

const brand = "#822b09";
const brandSoft = "#f6efe9";
const brandLine = "#efe4dc";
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

function currentUsername() {
  if (keycloak.tokenParsed === undefined) {
    return "";
  }
  if (keycloak.tokenParsed === null) {
    return "";
  }
  return textOrBlank(keycloak.tokenParsed.preferred_username);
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

function loadJobs(username) {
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

function saveJobs(username, list) {
  localStorage.setItem(storageKey(username), JSON.stringify(list));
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
  const username = currentUsername();
  const [jobs, setJobs] = useState(() => loadJobs(username));
  const [editingId, setEditingId] = useState("");
  const [editingField, setEditingField] = useState("");
  const [editValue, setEditValue] = useState("");
  const editDraftRef = useRef({ id: "", field: "", value: "" });
  const keepBlankRowRef = useRef(false);

  function updateJobs(nextList) {
    setJobs(nextList);
    saveJobs(username, nextList);
  }

  function updateJob(jobId, fields) {
    setJobs((current) => {
      const nextList = [];
      for (const job of current) {
        if (job.id === jobId) {
          nextList.push({ ...job, ...fields });
        } else {
          nextList.push(job);
        }
      }
      saveJobs(username, nextList);
      return nextList;
    });
  }

  function commitEdit(id, field, value) {
    if (id === "") {
      return;
    }
    updateJob(id, { [field]: value.trim() });
  }

  function removeIfBlank(id) {
    setJobs((current) => {
      let job = null;
      for (const item of current) {
        if (item.id === id) {
          job = item;
        }
      }
      if (job === null) {
        return current;
      }
      if (job.company.trim() !== "") {
        return current;
      }
      if (job.role.trim() !== "") {
        return current;
      }
      const nextList = [];
      for (const item of current) {
        if (item.id === id) {
          continue;
        }
        nextList.push(item);
      }
      saveJobs(username, nextList);
      return nextList;
    });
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
      id: nextJobId(jobs),
      company: "",
      role: "",
      link: "",
      status: "saved",
    };
    updateJobs([job, ...jobs]);
    startEdit(job, "company");
  }

  function deleteJob(jobId) {
    const remaining = [];
    for (const job of jobs) {
      if (job.id === jobId) {
        continue;
      }
      remaining.push(job);
    }
    updateJobs(remaining);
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
            No jobs yet. Click Add job.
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
