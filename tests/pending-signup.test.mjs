import { test } from "node:test";
import assert from "node:assert/strict";
import { rememberPendingSignup, readPendingSignup, pendingSignupPhoto, clearPendingSignup, clearPendingSignupPhoto } from "../src/utils/pendingSignup.js";

test("pending signup stores only safe details for the same UID and email, never a password", () => {
  const saved = new Map();
  globalThis.sessionStorage = { setItem: (k, v) => saved.set(k, v), getItem: (k) => saved.get(k), removeItem: (k) => saved.delete(k) };
  const file = { name: "synthetic.png" };
  rememberPendingSignup("u1", { email: "ME@example.test", name: "Name", phone: "123", bio: "Bio", referralCode: "REF", password: "never-store" }, file);
  const record = readPendingSignup("u1", "me@example.test");
  assert.equal(record.name, "Name"); assert.equal(record.photoWasSelected, true);
  assert.equal(pendingSignupPhoto("u1"), file);
  assert.equal(readPendingSignup("u1", "other@example.test"), null);
  assert.equal(readPendingSignup("u2", "me@example.test"), null);
  assert.doesNotMatch([...saved.values()].join(""), /never-store|password/);
  clearPendingSignupPhoto("u1"); assert.equal(pendingSignupPhoto("u1"), null);
  clearPendingSignup("u1"); assert.equal(readPendingSignup("u1", "me@example.test"), null); assert.equal(saved.size, 0);
  delete globalThis.sessionStorage;
});

test("pending signup still works in memory when session storage is blocked", () => {
  Object.defineProperty(globalThis, "sessionStorage", { configurable: true, get() { throw new Error("blocked"); } });
  rememberPendingSignup("u3", { email: "me@example.test", name: "Name" });
  assert.equal(readPendingSignup("u3", "me@example.test").name, "Name");
  clearPendingSignup("u3"); delete globalThis.sessionStorage;
});
