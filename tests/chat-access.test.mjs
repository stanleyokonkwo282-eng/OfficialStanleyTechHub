import { test } from "node:test";
import assert from "node:assert/strict";
import { authReturnFromSearch, authReturnSearch, safeAuthReturnPath, rememberAuthReturnPath, readAuthReturnPath, clearAuthReturnPath } from "../src/utils/authReturn.js";
import { prepareCallPush, enableCallPush, detachCallPushForLockedSession } from "../src/utils/callPush.js";

test("sign-in return paths preserve payment queries but never leave the site", () => {
  const data = new Map();
  globalThis.sessionStorage = {
    getItem: (key) => data.get(key) ?? null,
    setItem: (key, value) => data.set(key, value),
    removeItem: (key) => data.delete(key),
  };
  const callback = "/dashboard/chat-forum?topup=success&reference=receipt-123#details";
  assert.equal(safeAuthReturnPath(callback), callback);
  assert.equal(safeAuthReturnPath({ pathname: "/dashboard/chat-forum", search: "?reference=abc", hash: "#result" }), "/dashboard/chat-forum?reference=abc#result");
  assert.equal(authReturnFromSearch(authReturnSearch(callback)), callback);
  assert.equal(authReturnFromSearch("?returnTo=https%3A%2F%2Fevil.example"), "");
  for (const bad of ["https://evil.example", "//evil.example", "/\\evil.example", "/path\n//evil.example", "javascript:alert(1)"]) {
    assert.equal(safeAuthReturnPath(bad), "");
  }
  rememberAuthReturnPath(callback);
  assert.equal(readAuthReturnPath(), callback);
  clearAuthReturnPath();
  assert.equal(readAuthReturnPath(), "");
  data.set("chub_auth_return", JSON.stringify({ path: callback, at: Date.now() - 31 * 60 * 1000 }));
  assert.equal(readAuthReturnPath(), "");
  data.set("chub_auth_return", JSON.stringify({ path: "//evil.example", at: Date.now() }));
  assert.equal(readAuthReturnPath(), "");
  delete globalThis.sessionStorage;
});

test("a blocked sessionStorage does not lose the same-origin login return URL", () => {
  const blocked = () => { throw new Error("Storage blocked"); };
  globalThis.sessionStorage = { getItem: blocked, setItem: blocked, removeItem: blocked };
  try {
    const receipt = "/dashboard/chat-forum?topup=success&reference=receipt-456";
    assert.doesNotThrow(() => rememberAuthReturnPath(receipt));
    assert.doesNotThrow(clearAuthReturnPath);
    assert.equal(readAuthReturnPath(), "");
    assert.equal(authReturnFromSearch(authReturnSearch(receipt)), receipt);
  } finally { delete globalThis.sessionStorage; }
});

test("stale locked-session cleanup cannot overtake a new account's push enrollment in the same tab", async () => {
  const events = [];
  let releaseDetach;
  let detachStarted;
  const began = new Promise((resolve) => { detachStarted = resolve; });
  const held = new Promise((resolve) => { releaseDetach = resolve; });
  const sub = {
    endpoint: "https://fcm.googleapis.com/fake-device",
    toJSON: () => ({ endpoint: "https://fcm.googleapis.com/fake-device", keys: { p256dh: "fake", auth: "fake" } }),
    unsubscribe: async () => { events.push("device-unsubscribe"); return true; },
  };
  const worker = {
    active: true,
    pushManager: {
      getSubscription: async () => sub,
      subscribe: () => { events.push("device-subscribe"); return Promise.resolve(sub); },
    },
  };
  globalThis.window = { isSecureContext: true, PushManager: class {}, Notification: {} };
  globalThis.Notification = { permission: "granted" };
  Object.defineProperty(globalThis, "navigator", { configurable: true, value: { serviceWorker: {
    register: async () => worker,
    getRegistration: async () => worker,
  } } });
  const axios = {
    get: async () => ({ data: { publicKey: Buffer.alloc(65, 1).toString("base64url") } }),
    post: async (path) => {
      if (path.endsWith("/detach")) { events.push("detach-start"); detachStarted(); await held; events.push("detach-end"); }
      if (path.endsWith("/subscribe")) events.push("server-subscribe");
      return { data: { success: true } };
    },
  };
  try {
    assert.equal(await prepareCallPush(axios), true);
    let oldSession = true;
    const oldCleanup = detachCallPushForLockedSession(axios, () => oldSession);
    await began;
    oldSession = false;
    const newerEnrollment = enableCallPush(axios, () => true);
    // subscribe() itself must still be invoked synchronously from the tap.
    assert.ok(events.includes("device-subscribe"));
    assert.ok(!events.includes("server-subscribe"));
    releaseDetach();
    await oldCleanup;
    assert.equal(await newerEnrollment, true);
    assert.ok(events.indexOf("detach-end") < events.indexOf("server-subscribe"));
    assert.ok(!events.includes("device-unsubscribe"));
  } finally {
    delete globalThis.window;
    delete globalThis.Notification;
    delete globalThis.navigator;
  }
});

test("cross-tab binding does not register a subscription removed while waiting for the device lock", async () => {
  // Separate imports model independent browser tabs sharing a service worker.
  const tabA = await import("../src/utils/callPush.js?tab-a");
  const tabB = await import("../src/utils/callPush.js?tab-b");
  const events = [];
  let releaseDetach, detachStarted, lockTail = Promise.resolve(), generation = 0;
  const began = new Promise((resolve) => { detachStarted = resolve; });
  const held = new Promise((resolve) => { releaseDetach = resolve; });
  let current;
  const newSub = () => {
    const endpoint = `https://fcm.googleapis.com/test-device-${++generation}`;
    return { endpoint, toJSON: () => ({ endpoint, keys: { p256dh: "fake", auth: "fake" } }),
      unsubscribe: async () => { events.push("device-unsubscribe"); current = null; return true; } };
  };
  current = newSub();
  const worker = { active: true, pushManager: {
    getSubscription: async () => current,
    subscribe: () => { events.push("device-subscribe"); if (!current) current = newSub(); return Promise.resolve(current); },
  } };
  globalThis.window = { isSecureContext: true, PushManager: class {}, Notification: {} };
  globalThis.Notification = { permission: "granted" };
  Object.defineProperty(globalThis, "navigator", { configurable: true, value: {
    serviceWorker: { register: async () => worker, getRegistration: async () => worker },
    locks: { request: (_name, _options, work) => {
      const task = lockTail.then(work, work); lockTail = task.catch(() => {}); return task;
    } },
  } });
  const axios = {
    get: async () => ({ data: { publicKey: Buffer.alloc(65, 1).toString("base64url") } }),
    post: async (path) => {
      if (path.endsWith("/detach")) { events.push("detach-start"); detachStarted(); await held; events.push("detach-end"); }
      if (path.endsWith("/subscribe")) events.push("server-subscribe");
      return { data: { success: true } };
    },
  };
  try {
    await Promise.all([tabA.prepareCallPush(axios), tabB.prepareCallPush(axios)]);
    const oldCleanup = tabA.detachCallPushForLockedSession(axios, () => true);
    await began;
    const newEnrollment = tabB.enableCallPush(axios, () => true);
    assert.ok(events.includes("device-subscribe"), "the subscription begins inside the tap");
    releaseDetach();
    await oldCleanup;
    await assert.rejects(newEnrollment, /Tap Enable again/);
    assert.ok(!events.includes("server-subscribe"), "a dead endpoint was not bound");
    assert.equal(await tabB.enableCallPush(axios, () => true), true);
    assert.ok(events.indexOf("device-unsubscribe") < events.indexOf("server-subscribe"));
  } finally {
    delete globalThis.window; delete globalThis.Notification; delete globalThis.navigator;
  }
});
