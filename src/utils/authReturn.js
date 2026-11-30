// A payment callback may land at sign-in while the session is expired. Keep
// its same-origin path, query and hash through Google’s full-page redirect.
const KEY = "chub_auth_return";
const MAX_AGE_MS = 30 * 60 * 1000;

export function safeAuthReturnPath(value) {
  const candidate = typeof value === "string" ? value : value && typeof value.pathname === "string"
    ? `${value.pathname}${typeof value.search === "string" ? value.search : ""}${typeof value.hash === "string" ? value.hash : ""}`
    : "";
  const unsafe = candidate.includes("\\") || Array.from(candidate).some((character) => {
    const code = character.charCodeAt(0);
    return code < 32 || code === 127;
  });
  if (!candidate.startsWith("/") || candidate.startsWith("//") || unsafe) return "";
  try {
    const base = "https://return.invalid";
    const url = new URL(candidate, base);
    return url.origin === base ? `${url.pathname}${url.search}${url.hash}` : "";
  } catch {
    return "";
  }
}

// Keep the return path in the login URL as well as router state. A full-page
// auth redirect may discard state, and sessionStorage can be unavailable.
export function authReturnSearch(value) {
  const path = safeAuthReturnPath(value);
  return path ? `?${new URLSearchParams({ returnTo: path }).toString()}` : "";
}

export function authReturnFromSearch(search) {
  try { return safeAuthReturnPath(new URLSearchParams(search).get("returnTo")); }
  catch { return ""; }
}

export function rememberAuthReturnPath(value) {
  try {
    const path = safeAuthReturnPath(value);
    if (path) sessionStorage.setItem(KEY, JSON.stringify({ path, at: Date.now() }));
    else sessionStorage.removeItem(KEY);
  } catch { /* Storage may be blocked; router state still works for popup/email login. */ }
}

export function readAuthReturnPath() {
  try {
    const saved = JSON.parse(sessionStorage.getItem(KEY) || "null");
    if (!saved || !Number.isFinite(saved.at) || Date.now() - saved.at < 0 || Date.now() - saved.at > MAX_AGE_MS) return "";
    return safeAuthReturnPath(saved.path);
  } catch { return ""; }
}

export function clearAuthReturnPath() {
  try { sessionStorage.removeItem(KEY); } catch { /* Storage unavailable. */ }
}
