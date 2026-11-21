const supported = () => typeof window !== "undefined" && window.isSecureContext &&
  "serviceWorker" in navigator && "PushManager" in window && "Notification" in window;
const fromBase64 = (key) => {
  const padded = `${key}${"=".repeat((4 - key.length % 4) % 4)}`.replace(/-/g, "+").replace(/_/g, "/");
  return Uint8Array.from(atob(padded), (character) => character.charCodeAt(0));
};
const registration = async () => {
  const worker = await navigator.serviceWorker.register("/call-alerts-sw.js", { scope: "/" });
  if (worker.active) return worker;
  return navigator.serviceWorker.ready;
};
let materials = null;
let preparing = null;

// Load prerequisites without prompting. In Safari/iOS, subscribe itself must
// begin immediately inside the user's tap, not after a network request.
export function prepareCallPush(axiosSecure) {
  if (!supported()) return Promise.resolve(false);
  if (materials) return Promise.resolve(true);
  if (!preparing) {
    preparing = Promise.all([registration(), axiosSecure.get("/forum/push/public-key")]).then(([worker, response]) => {
      const publicKey = response.data?.publicKey;
      if (!publicKey) throw new Error("Call alert configuration is unavailable.");
      materials = { worker, applicationServerKey: fromBase64(publicKey) };
      return true;
    }).finally(() => { preparing = null; });
  }
  return preparing;
}

// Invoke directly from the enable button. Do not await before subscribe(): that
// can lose the transient user activation required by Safari and Firefox.
export async function enableCallPush(axiosSecure, isCurrent = () => true) {
  if (!supported()) throw new Error("Call alerts are not supported here. On iPhone/iPad, add Academy to your Home Screen and open it there.");
  if (Notification.permission === "denied") throw new Error("Call alerts are blocked. Allow notifications in your browser or device settings.");
  if (!materials) throw new Error("Call alerts are still preparing. Please retry setup.");
  const { worker, applicationServerKey } = materials;
  let pending;
  try {
    // This one operation both requests permission (if needed) and subscribes.
    pending = worker.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey });
  } catch (error) { throw new Error(error?.message || "The browser could not start call alerts."); }
  let sub;
  try { sub = await pending; }
  catch (error) {
    if (error?.name === "InvalidStateError") {
      const existing = await worker.pushManager.getSubscription().catch(() => null);
      if (existing && isCurrent()) await existing.unsubscribe().catch(() => {});
      throw new Error("Call alert setup changed. Tap Enable again to renew this device.");
    }
    if (Notification.permission === "denied" || error?.name === "NotAllowedError") throw new Error("Call alerts are blocked. Allow notifications in your browser or device settings.");
    throw new Error("Your browser could not register call alerts. Check your connection and try again.");
  }
  if (!isCurrent()) throw new Error("The signed-in account changed. Please enable alerts again.");
  try { await axiosSecure.post("/forum/push/subscribe", { subscription: sub.toJSON() }); }
  catch (error) { if (isCurrent()) await sub.unsubscribe().catch(() => {}); throw error; }
  return isCurrent();
}

// Restore only this account's enrollment. A different account using the same
// browser must opt in itself; clean up the previous account's device binding.
export async function restoreCallPush(axiosSecure, isCurrent = () => true) {
  if (!supported() || Notification.permission !== "granted") return false;
  const worker = await navigator.serviceWorker.getRegistration("/");
  if (!isCurrent()) return false;
  const sub = await worker?.pushManager?.getSubscription();
  if (!isCurrent() || !sub) return false;
  const result = await axiosSecure.post("/forum/push/status", { endpoint: sub.endpoint });
  if (!isCurrent()) return false;
  if (result.data?.enabled === true) return true;
  try { await axiosSecure.post("/forum/push/detach", { subscription: sub.toJSON() }); }
  finally { if (isCurrent()) await sub.unsubscribe().catch(() => {}); }
  return false;
}

export async function disableCallPush(axiosSecure, isCurrent = () => true) {
  if (!supported()) return;
  const worker = await navigator.serviceWorker.getRegistration("/");
  const sub = await worker?.pushManager?.getSubscription();
  if (!sub || !isCurrent()) return;
  // On a server/network failure keep the subscription so the user can retry
  // rather than claiming that alerts are off while the server still sends.
  await axiosSecure.post("/forum/push/unsubscribe", { endpoint: sub.endpoint });
  if (isCurrent()) await sub.unsubscribe();
}

// Do not leave a shared device enrolled after explicit logout. The local
// unsubscribe is attempted even offline; the authenticated server revoke uses
// keepalive, so a navigation does not normally cancel it.
export async function revokeCallPushForLogout(firebaseUser) {
  if (!supported()) return;
  const worker = await navigator.serviceWorker.getRegistration("/");
  const sub = await worker?.pushManager?.getSubscription();
  if (!sub) return;
  const endpoint = sub.endpoint;
  const tokenPromise = firebaseUser?.getIdToken?.().catch(() => null);
  await sub.unsubscribe().catch(() => {});
  const token = await tokenPromise;
  if (token && import.meta.env.VITE_BASE_URL) {
    fetch(`${import.meta.env.VITE_BASE_URL}/forum/push/unsubscribe`, {
      method: "POST", keepalive: true,
      headers: { "Content-Type": "application/json", Authorization: `Bearer ${token}` },
      body: JSON.stringify({ endpoint }),
    }).catch(() => {});
  }
}
