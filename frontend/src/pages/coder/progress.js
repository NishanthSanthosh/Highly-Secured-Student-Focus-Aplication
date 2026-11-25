// Remembers each student's code and solved problems in this browser.

function storageKey(username) {
  let owner = username;
  if (owner === undefined || owner === null || owner === "") {
    owner = "guest";
  }
  return `student-focus-coder:${owner}`;
}

export function loadProgress(username) {
  const empty = { solved: {}, code: {} };
  const raw = localStorage.getItem(storageKey(username));
  if (raw === null) {
    return empty;
  }
  try {
    const data = JSON.parse(raw);
    return {
      solved: data.solved && typeof data.solved === "object" ? data.solved : {},
      code: data.code && typeof data.code === "object" ? data.code : {},
    };
  } catch {
    return empty;
  }
}

export function saveProgress(username, progress) {
  localStorage.setItem(storageKey(username), JSON.stringify(progress));
}
