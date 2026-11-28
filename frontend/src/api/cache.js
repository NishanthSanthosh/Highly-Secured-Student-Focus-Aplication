const entries = {};
let pendingWrites = 0;

export function peekCache(key) {
  return entries[key];
}

export function putCache(key, value) {
  entries[key] = value;
}

export function clearCache() {
  const keys = Object.keys(entries);
  for (let i = 0; i < keys.length; i++) {
    delete entries[keys[i]];
  }
}

export function writeStarted() {
  pendingWrites = pendingWrites + 1;
}

export function writeFinished() {
  if (pendingWrites > 0) {
    pendingWrites = pendingWrites - 1;
  }
}

export function hasPendingWrites() {
  return pendingWrites > 0;
}
