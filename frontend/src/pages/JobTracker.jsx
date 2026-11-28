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

const jobStatusOptions = createListCollection({
  items: [
    { label: "Saved", value: "saved" },
    { label: "Applied", value: "applied" },
    { label: "Interview", value: "interview" },
    { label: "Offer", value: "offer" },
    { label: "Rejected", value: "rejected" },
  ],
});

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

export default function JobTracker() {
  const auth = useAuth();
  const username = usernameFromUser(auth.user);
  const cacheKey = "jobs:" + username;
  const cached = peekCache(cacheKey);

  const [jobs, setJobs] = useState(cached === undefined ? [] : cached.jobs);
  const [savedIds, setSavedIds] = useState(
    cached === undefined || cached.savedIds === undefined
      ? {}
      : cached.savedIds,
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
        const data = await apiRequest("/jobs", {}, "Could not load jobs");
        if (cancelled) {
          return;
        }

        const list = [];
        const ids = {};
        if (Array.isArray(data)) {
          for (let i = 0; i < data.length; i++) {
            const item = data[i];
            let status = "saved";
            for (let j = 0; j < jobStatusOptions.items.length; j++) {
              if (jobStatusOptions.items[j].value === item.status) {
                status = item.status;
              }
            }

            const job = {
              id: String(item.jobId),
              company:
                item.company === undefined || item.company === null
                  ? ""
                  : String(item.company),
              role:
                item.role === undefined || item.role === null
                  ? ""
                  : String(item.role),
              link:
                item.link === undefined || item.link === null
                  ? ""
                  : String(item.link),
              status: status,
            };
            list.push(job);
            ids[job.id] = true;
          }
        }

        setJobs(list);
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
    if (job.company.trim() === "" && job.role.trim() === "") {
      return nextSavedIds;
    }

    const body = {
      company: job.company,
      role: job.role,
      link: job.link,
      status: job.status,
    };

    if (nextSavedIds[job.id] === true) {
      await apiRequest(
        "/jobs/" + encodeURIComponent(job.id),
        { method: "PATCH", body: JSON.stringify(body) },
        "Could not save job",
      );
      return nextSavedIds;
    }

    await apiRequest(
      "/jobs",
      {
        method: "POST",
        body: JSON.stringify(
          Object.assign({}, body, { jobId: job.id }),
        ),
      },
      "Could not save job",
    );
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

    if (updatedJob.company.trim() === "" && updatedJob.role.trim() === "") {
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

    if (updatedJob.company.trim() === "" && updatedJob.role.trim() === "") {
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
    const value = job[field];
    setEditValue(value === undefined || value === null ? "" : String(value));
  }

  function finishEdit() {
    const id = editingId;
    const field = editingField;
    const value = editValue;
    closeEdit();
    commitEdit(id, field, value);
  }

  function addJob() {
    let biggestId = 0;
    for (let i = 0; i < jobs.length; i++) {
      const match = String(jobs[i].id).match(/^job-(\d+)$/);
      if (match !== null) {
        const num = Number(match[1]);
        if (num > biggestId) {
          biggestId = num;
        }
      }
    }

    const job = {
      id: "job-" + (biggestId + 1),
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
      await apiRequest(
        "/jobs/" + encodeURIComponent(jobId),
        { method: "DELETE" },
        "Could not delete job",
      );
      setErrorText("");
    } catch (err) {
      setJobs(previousJobs);
      setSavedIds(previousSaved);
      setErrorText(errorMessage(err, "Could not delete job"));
    }
  }

  return (
    <Box background={pageBg}>
      {errorText !== "" && (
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
              <Table.ColumnHeader style={headerCell}>
                Company
              </Table.ColumnHeader>
              <Table.ColumnHeader style={headerCell}>Role</Table.ColumnHeader>
              <Table.ColumnHeader style={headerCell}>Link</Table.ColumnHeader>
              <Table.ColumnHeader
                style={Object.assign({}, headerCell, { width: "150px" })}
              >
                Status
              </Table.ColumnHeader>
              <Table.ColumnHeader
                style={Object.assign({}, headerCell, { width: "48px" })}
              />
            </Table.Row>
          </Table.Header>
          <Table.Body>
            {jobs.length === 0 ? (
              <Table.Row>
                <Table.Cell
                  colSpan={5}
                  style={Object.assign({}, bodyCell, {
                    textAlign: "center",
                    color: "#9ca3af",
                    fontSize: "14px",
                  })}
                >
                  {loading ? "Loading jobs..." : "No jobs yet. Click Add job."}
                </Table.Cell>
              </Table.Row>
            ) : (
              jobs.map(function (job) {
                const editingCompany =
                  editingId === job.id && editingField === "company";
                const editingRole =
                  editingId === job.id && editingField === "role";
                const editingLink =
                  editingId === job.id && editingField === "link";
                const linkValue =
                  job.link === undefined || job.link === null
                    ? ""
                    : String(job.link);
                const linkHref = linkValue.startsWith("http")
                  ? linkValue
                  : "https://" + linkValue;

                return (
                  <Table.Row key={job.id}>
                    <Table.Cell style={bodyCell}>
                      {editingCompany ? (
                        <Input
                          style={inlineInputStyle}
                          value={editValue}
                          placeholder="Company"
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
                      ) : (
                        <Box
                          fontSize="sm"
                          fontWeight="600"
                          color={
                            job.company === "" ? "#9ca3af" : "#1f2937"
                          }
                          cursor="text"
                          borderRadius="6px"
                          padding="0.2rem 0.15rem"
                          _hover={{ background: brandSoft }}
                          onClick={function () {
                            startEdit(job, "company");
                          }}
                        >
                          {job.company === "" ? "Company" : job.company}
                        </Box>
                      )}
                    </Table.Cell>

                    <Table.Cell style={bodyCell}>
                      {editingRole ? (
                        <Input
                          style={inlineInputStyle}
                          value={editValue}
                          placeholder="Role"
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
                      ) : (
                        <Box
                          fontSize="sm"
                          fontWeight="500"
                          color={job.role === "" ? "#9ca3af" : "#1f2937"}
                          cursor="text"
                          borderRadius="6px"
                          padding="0.2rem 0.15rem"
                          _hover={{ background: brandSoft }}
                          onClick={function () {
                            startEdit(job, "role");
                          }}
                        >
                          {job.role === "" ? "Role" : job.role}
                        </Box>
                      )}
                    </Table.Cell>

                    <Table.Cell style={bodyCell}>
                      {editingLink ? (
                        <Input
                          style={inlineInputStyle}
                          value={editValue}
                          placeholder="Add link"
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
                      ) : linkValue !== "" ? (
                        <Link
                          href={linkHref}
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
                            startEdit(job, "link");
                          }}
                        >
                          {linkValue}
                        </Link>
                      ) : (
                        <Box
                          fontSize="sm"
                          fontWeight="500"
                          color="#9ca3af"
                          cursor="text"
                          borderRadius="6px"
                          padding="0.2rem 0.15rem"
                          _hover={{ background: brandSoft }}
                          onClick={function () {
                            startEdit(job, "link");
                          }}
                        >
                          Add link
                        </Box>
                      )}
                    </Table.Cell>

                    <Table.Cell style={bodyCell}>
                      <Select.Root
                        collection={jobStatusOptions}
                        value={[job.status]}
                        onValueChange={function (details) {
                          const nextStatus = details.value[0];
                          if (
                            nextStatus === undefined ||
                            nextStatus === ""
                          ) {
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
                                  <Select.ItemText>
                                    {item.label}
                                  </Select.ItemText>
                                </Select.Item>
                              );
                            })}
                          </Select.Content>
                        </Select.Positioner>
                      </Select.Root>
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
                        aria-label="Delete job"
                        onClick={function () {
                          deleteJob(job.id);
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
