/* eslint-disable react-refresh/only-export-components */
import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from "react";
import { auth } from "../../firebase.config";
import useAuth from "../hooks/useAuth";
import useAxiosSecure from "../hooks/useAxiosSecure";

const ForumAccessContext = createContext({ access: null, loading: false, error: "", refresh: async () => null });
export const useForumAccess = () => useContext(ForumAccessContext);

export function ForumAccessProvider({ children }) {
  const { user, firebaseUser } = useAuth();
  const axiosSecure = useAxiosSecure();
  const firebaseUid = firebaseUser?.uid || user?.uid || "";
  const identity = user?._id || user?.uid || user?.email || "";
  const scope = `${firebaseUid || identity}:${user?._id || ""}`;
  const [state, setState] = useState({ scope: "", access: null, loading: false, error: "" });
  const currentScope = useRef(scope);
  const sequence = useRef(0);
  const retries = useRef({ scope, failures: 0 });
  currentScope.current = scope;
  if (retries.current.scope !== scope) retries.current = { scope, failures: 0 };
  const isCurrent = useCallback(() => currentScope.current === scope &&
    (!auth || !firebaseUid || auth.currentUser?.uid === firebaseUid), [scope, firebaseUid]);

  const refresh = useCallback(async ({ force = false } = {}) => {
    if (!identity || !isCurrent()) return null;
    const requestId = ++sequence.current;
    setState((previous) => previous.scope === scope && previous.access
      ? { ...previous, error: "" }
      : { scope, access: null, loading: true, error: "" });
    try {
      const response = await axiosSecure.get(`/forum/access${force ? "?retry=1" : ""}`, { skipAuthRedirect: true, timeout: 20000 });
      const access = response.data;
      if (isCurrent() && requestId === sequence.current) {
        retries.current.failures = 0;
        setState({ scope, access, loading: false, error: "" });
      }
      return access;
    } catch (error) {
      if (isCurrent() && requestId === sequence.current) {
        retries.current.failures = Math.min(retries.current.failures + 1, 5);
        setState((previous) => ({
          scope, access: previous.scope === scope ? previous.access : null, loading: false,
          error: error.response?.data?.error || "Could not check chat access. Please try again.",
        }));
      }
      return null;
    }
  }, [axiosSecure, identity, isCurrent, scope]);

  useEffect(() => {
    if (!identity) { sequence.current += 1; return undefined; }
    let active = true;
    const check = () => { if (active) refresh(); };
    const onVisible = () => { if (document.visibilityState === "visible") check(); };
    const onDenied = () => {
      if (!active) return;
      // Hide an already-open forum immediately after a server-side revocation.
      setState({ scope, access: null, loading: true, error: "" });
      refresh();
    };
    check();
    // Teacher entitlements can expire or be revoked; a purchased pack does not.
    const timer = setInterval(check, 45000);
    document.addEventListener("visibilitychange", onVisible);
    window.addEventListener("academy:forum-access-changed", onDenied);
    return () => {
      active = false;
      clearInterval(timer);
      document.removeEventListener("visibilitychange", onVisible);
      window.removeEventListener("academy:forum-access-changed", onDenied);
    };
  }, [identity, refresh, scope]);

  // A newly signed-in Google/Firebase account can reach this provider a few
  // seconds before its MongoDB profile is created. Recover automatically from
  // that race (and transient network errors) instead of requiring a reload.
  useEffect(() => {
    if (!identity || state.scope !== scope || !state.error || state.access) return undefined;
    const delay = Math.min(60000, 5000 * 2 ** Math.max(0, retries.current.failures - 1));
    const timer = setTimeout(() => refresh(), delay);
    return () => clearTimeout(timer);
  }, [identity, scope, state.scope, state.error, state.access, refresh]);

  const sameScope = !!identity && state.scope === scope;
  const value = useMemo(() => ({
    access: sameScope ? state.access : null,
    loading: !!identity && (!sameScope || state.loading),
    error: sameScope ? state.error : "",
    refresh,
  }), [sameScope, state.access, state.loading, state.error, identity, refresh]);
  return <ForumAccessContext.Provider value={value}>{children}</ForumAccessContext.Provider>;
}
