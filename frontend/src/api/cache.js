// A small in-memory cache so a page can show what it had last time while the
// fresh copy is fetched. Rules that keep it safe:
//
// - Memory only: nothing is written to disk, and it is gone when the tab
//   closes or the student signs out (sign-out reloads the page).
// - Keys include the username, so one student's data is never shown to
//   another on the same tab.
// - It is only for the first paint. Pages still fetch on every visit and
//   replace the cached copy with the server's.
// - Every change made on a page also updates its cached copy.
// - While a change is still being sent to the server, a fetched copy (which
//   may not include that change yet) is not allowed to replace what is on
//   screen. Pages tell us about changes with writeStarted / writeFinished.

const entries = new Map();
let pendingWrites = 0;

export function peekCache(key) {
  return entries.get(key);
}

export function putCache(key, value) {
  entries.set(key, value);
}

export function clearCache() {
  entries.clear();
}

export function writeStarted() {
  pendingWrites += 1;
}

export function writeFinished() {
  pendingWrites = Math.max(0, pendingWrites - 1);
}

export function hasPendingWrites() {
  return pendingWrites > 0;
}
