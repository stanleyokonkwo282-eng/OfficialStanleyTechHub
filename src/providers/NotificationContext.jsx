/* eslint-disable react-refresh/only-export-components */
import { createContext, useCallback, useEffect, useMemo, useRef, useState } from "react";
import useAuth from "../hooks/useAuth";
import useAxiosSecure from "../hooks/useAxiosSecure";
import { auth } from "../../firebase.config";
import { prepareCallPush, enableCallPush, disableCallPush, restoreCallPush, detachCallPushForLockedSession } from "../utils/callPush";
import { useForumAccess } from "./ForumAccessContext";
import { playDeliverySound, playMessageSound, playNotificationSound, showBrowserNotification, unlockSound } from "../utils/sound";

export const NotificationContext = createContext(null);

export const NotificationProvider = ({ children }) => {
  const axiosSecure = useAxiosSecure();
  const { user, firebaseUser } = useAuth();
  const { access } = useForumAccess();
  const chatAllowed = access?.allowed === true;
  const chatLocked = access?.allowed === false;
  const identity = user?._id || user?.uid || user?.email || "";
  const firebaseUid = firebaseUser?.uid || user?.uid || "";
  const isAdmin = user?.role === "admin";
  const [adminItems, setAdminItems] = useState([]);
  const [callNotifications, setCallNotifications] = useState([]);
  const [adminUnread, setAdminUnread] = useState(0);
  const [callUnread, setCallUnread] = useState(0);
  const [isLoading, setIsLoading] = useState(false);
  const [pushEnabled, setPushEnabled] = useState(false);
  const [pushBusy, setPushBusy] = useState(false);
  const [pushReady, setPushReady] = useState(false);
  const [pushError, setPushError] = useState("");
  const scope = `${identity}:${isAdmin ? "admin" : "member"}:${chatAllowed ? "chat" : chatLocked ? "locked" : "checking"}`;
  const [stateScope, setStateScope] = useState(scope);
  const activeScope = useRef(scope);
  const knownCallIds = useRef(null);
  const knownAdminIds = useRef(null);
  const fetchSequence = useRef(0);
  activeScope.current = scope;
  // Firebase can switch users before React processes the auth-state update.
  const isCurrent = useCallback(() => activeScope.current === scope &&
    (!auth || !firebaseUid || auth.currentUser?.uid === firebaseUid), [scope, firebaseUid]);

  const fetchNotifications = useCallback(async ({ silent = false } = {}) => {
    if (!identity || !isCurrent()) return;
    const sequence = ++fetchSequence.current;
    if (!silent) setIsLoading(true);
    const requests = [chatAllowed ? axiosSecure.get("/forum/call-notifications") : Promise.resolve(null)];
    if (isAdmin) requests.push(axiosSecure.get("/notifications", { skipAuthRedirect: true }));
    const results = await Promise.allSettled(requests);
    if (!isCurrent() || sequence !== fetchSequence.current) return;
    if (chatAllowed && results[0].status === "fulfilled") {
      const data = results[0].value.data || {};
      const items = (data.notifications || []).map((item) => ({ ...item, kind: "call" }));
      if (knownCallIds.current && items.some((item) => !item.read && !knownCallIds.current.has(String(item._id)))) playNotificationSound();
      knownCallIds.current = new Set(items.map((item) => String(item._id)));
      setCallNotifications(items);
      setCallUnread(data.unread ?? items.filter((item) => !item.read).length);
    } else if (!chatAllowed) { setCallNotifications([]); setCallUnread(0); }
    if (isAdmin && results[1]?.status === "fulfilled") {
      const data = results[1].value.data || {};
      const items = (data.notifications || []).map((item) => ({ ...item, kind: "admin" }));
      if (knownAdminIds.current && items.some((item) => !item.read && !knownAdminIds.current.has(String(item._id)))) playNotificationSound();
      knownAdminIds.current = new Set(items.map((item) => String(item._id)));
      setAdminItems(items);
      setAdminUnread(data.unread ?? items.filter((item) => !item.read).length);
    } else if (!isAdmin) { setAdminItems([]); setAdminUnread(0); }
    // A newer silent refresh can supersede a manual one; either way, the
    // latest completed request clears its spinner.
    setIsLoading(false);
  }, [axiosSecure, identity, isAdmin, isCurrent, chatAllowed]);

  useEffect(() => {
    knownCallIds.current = null; knownAdminIds.current = null;
    setAdminItems([]); setCallNotifications([]); setAdminUnread(0); setCallUnread(0);
    setPushEnabled(false); setPushBusy(false); setPushReady(false); setPushError(""); setIsLoading(false);
    setStateScope(scope);
    if (!identity) return undefined;
    let active = true;
    const sameSession = () => active && isCurrent();
    const tick = () => { if (active) fetchNotifications({ silent: true }); };
    const visible = () => { if (document.visibilityState === "visible") tick(); };
    const onPush = (event) => { if (event.data?.kind === "academy-call-push") tick(); };
    document.addEventListener("visibilitychange", visible);
    navigator.serviceWorker?.addEventListener("message", onPush);
    const timer = setInterval(tick, 15000);
    tick();
    if (chatAllowed) {
      prepareCallPush(axiosSecure).then((ready) => { if (sameSession()) setPushReady(ready); }).catch(() => {});
      setPushBusy(true);
      restoreCallPush(axiosSecure, sameSession)
        .then((enabled) => { if (sameSession()) setPushEnabled(enabled); })
        .catch(() => { if (sameSession()) setPushError("Could not check call alerts on this device. Check your connection and try again."); })
        .finally(() => { if (sameSession()) setPushBusy(false); });
    } else if (chatLocked) {
      detachCallPushForLockedSession(axiosSecure, sameSession).catch(() => {});
    }
    return () => { active = false; clearInterval(timer); document.removeEventListener("visibilitychange", visible); navigator.serviceWorker?.removeEventListener("message", onPush); };
  }, [identity, axiosSecure, fetchNotifications, isCurrent, scope, chatAllowed, chatLocked]);

  // Every signed-in page receives the actual pending payload before the client
  // acknowledges delivery. Neither this nor a sender chime means it was read.
  useEffect(() => {
    if (!identity || !chatAllowed) return undefined;
    let active = true, busy = false;
    const poll = async () => {
      if (!active || !isCurrent() || busy) return;
      busy = true;
      try {
        const pending = await axiosSecure.get("/forum/messages/pending");
        if (!active || !isCurrent()) return;
        const messages = Array.isArray(pending.data?.messages) ? pending.data.messages : [];
        if (messages.length) {
          const ids = messages.map((message) => message._id).filter(Boolean);
          if (ids.length) {
            const ack = await axiosSecure.post("/forum/messages/acknowledge", { ids });
            if (!active || !isCurrent()) return;
            if (ack.data?.acknowledged?.length) {
              playMessageSound();
              showBrowserNotification("New message", "You received a message in Academy Messenger.", "academy-message");
            }
          }
        }
        const delivered = await axiosSecure.post("/forum/messages/delivery-events", {});
        if (active && isCurrent() && delivered.data?.count > 0) playDeliverySound();
      } catch { /* retry on the next poll without interrupting the site */ }
      finally { busy = false; }
    };
    const visible = () => { if (document.visibilityState === "visible") poll(); };
    const timer = setInterval(poll, 5000);
    document.addEventListener("visibilitychange", visible);
    poll();
    return () => { active = false; clearInterval(timer); document.removeEventListener("visibilitychange", visible); };
  }, [identity, axiosSecure, isCurrent, chatAllowed]);

  // Unlock audio only in response to user interaction; browsers may still mute.
  useEffect(() => {
    const unlock = () => unlockSound();
    window.addEventListener("pointerdown", unlock, { passive: true });
    window.addEventListener("keydown", unlock);
    return () => { window.removeEventListener("pointerdown", unlock); window.removeEventListener("keydown", unlock); };
  }, []);

  const refreshNotifications = useCallback(() => fetchNotifications(), [fetchNotifications]);
  const markAsRead = useCallback(async (id, kind = "admin") => {
    if (!id || (kind === "call" && !chatAllowed)) return;
    try {
      await axiosSecure.patch(kind === "call" ? `/forum/call-notifications/${encodeURIComponent(id)}/read` : `/notifications/${encodeURIComponent(id)}/read`);
      await fetchNotifications({ silent: true });
    } catch { /* leave the unread indication in place */ }
  }, [axiosSecure, fetchNotifications, chatAllowed]);
  const markAllAsRead = useCallback(async (scope = "all") => {
    const requests = [];
    if (chatAllowed && scope !== "admin") requests.push(axiosSecure.post("/forum/call-notifications/read-all"));
    if (isAdmin && scope !== "call") requests.push(axiosSecure.post("/notifications/read-all"));
    await Promise.allSettled(requests);
    await fetchNotifications({ silent: true });
  }, [axiosSecure, fetchNotifications, isAdmin, chatAllowed]);
  const enablePush = useCallback(async () => {
    if (!chatAllowed) { setPushError("Unlock Chat Forum to enable call alerts."); return; }
    setPushBusy(true); setPushError("");
    try {
      if (!pushReady) {
        const ready = await prepareCallPush(axiosSecure);
        if (!ready) throw new Error("Call alerts are not supported here. On iPhone/iPad, add Academy to your Home Screen and open it there.");
        if (isCurrent()) {
          setPushReady(true);
          setPushError("Call alerts are ready. Tap Enable again to allow notifications.");
        }
        return;
      }
      const enabled = await enableCallPush(axiosSecure, isCurrent);
      if (isCurrent()) setPushEnabled(enabled);
    } catch (error) { if (isCurrent()) setPushError(error?.message || "Call alerts could not be enabled. Please try again."); }
    finally { if (isCurrent()) setPushBusy(false); }
  }, [axiosSecure, pushReady, isCurrent, chatAllowed]);
  const disablePush = useCallback(async () => {
    setPushBusy(true); setPushError("");
    try { await disableCallPush(axiosSecure, isCurrent); if (isCurrent()) setPushEnabled(false); }
    catch { if (isCurrent()) setPushError("Could not turn off call alerts. Check your connection and try again."); }
    finally { if (isCurrent()) setPushBusy(false); }
  }, [axiosSecure, isCurrent]);
  const sameScope = stateScope === scope;
  // Effects reset state after rendering. Mask old account/role data immediately
  // during a switch, before that reset or any network request has completed.
  const notifications = useMemo(() => sameScope ? [...adminItems, ...callNotifications].sort((a, b) =>
    new Date(b.endedAt || b.createdAt).getTime() - new Date(a.endedAt || a.createdAt).getTime()) : [], [sameScope, adminItems, callNotifications]);
  return (
    <NotificationContext.Provider value={{
      notifications, callNotifications: sameScope ? callNotifications : [], callUnread: sameScope ? callUnread : 0,
      unreadCount: sameScope ? adminUnread + callUnread : 0, isLoading: sameScope && isLoading,
      refreshNotifications, markAsRead, markAllAsRead, pushEnabled: sameScope && pushEnabled,
      pushBusy: !sameScope || pushBusy, pushError: sameScope ? pushError : "", enablePush, disablePush,
      chatAccessAllowed: chatAllowed,
    }}>
      {children}
    </NotificationContext.Provider>
  );
};
export default NotificationContext;
