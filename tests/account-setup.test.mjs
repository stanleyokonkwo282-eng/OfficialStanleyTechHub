import { test } from "node:test";
import assert from "node:assert/strict";
import { loadVerifiedAccount } from "../src/utils/accountSetup.js";
import { rememberPendingSignup, readPendingSignup, clearPendingSignup } from "../src/utils/pendingSignup.js";

const user = { uid: "setup-uid", email: "setup@example.test", emailVerified: true, displayName: "Setup", photoURL: "", getIdToken: async () => "fake-token" };
const missing = () => Object.assign(new Error("missing"), { response: { status: 404 } });
const options = (http, extra = {}) => ({ http, baseUrl: "https://api.example.test", firebaseUser: user, isCurrent: () => true, ...extra });

test("existing verified account is loaded without re-registering or altering its records", async () => {
  rememberPendingSignup(user.uid, { email: user.email, name: "Ignore this", referralCode: "OLD" });
  let posts = 0;
  const result = await loadVerifiedAccount(options({ get: async () => ({ data: { points: 199, role: "teacher" } }), post: async () => { posts++; } }, { createIfMissing: true }));
  assert.equal(result.profile.points, 199); assert.equal(result.profile.role, "teacher"); assert.equal(posts, 0);
  assert.equal(readPendingSignup(user.uid, user.email), null);
});

test("unverified email never makes an account request", async () => {
  let calls = 0; const http = { get: async () => { calls++; }, post: async () => { calls++; } };
  await assert.rejects(() => loadVerifiedAccount(options(http, { firebaseUser: { ...user, emailVerified: false }, createIfMissing: true })), { code: "EMAIL_VERIFICATION_REQUIRED" });
  assert.equal(calls, 0);
});

test("concurrent verified signup setup retains referral and uploads a selected photo once", async () => {
  const fakeFile = { name: "synthetic.png" };
  rememberPendingSignup(user.uid, { email: user.email, name: "Student", phone: "123", referralCode: "REF" }, fakeFile);
  let record, posts = 0, uploads = 0;
  const http = { get: async () => { if (!record) throw missing(); return { data: record }; },
    post: async (_url, payload) => { posts++; record = { ...payload, role: "student", points: 250 }; return { data: record }; } };
  const uploadPhoto = async (file, fb) => { uploads++; assert.equal(file, fakeFile); assert.equal(fb.uid, user.uid); await new Promise(r => setTimeout(r, 10)); return "https://example.test/photo.png"; };
  const [first, second] = await Promise.all([loadVerifiedAccount(options(http, { createIfMissing: true, uploadPhoto })), loadVerifiedAccount(options(http, { createIfMissing: true, uploadPhoto }))]);
  assert.equal(posts, 1); assert.equal(uploads, 1); assert.equal(first.profile.referralCode, "REF");
  assert.equal(second.profile.photoURL, "https://example.test/photo.png"); assert.equal(readPendingSignup(user.uid, user.email), null);
});

test("failed photo upload does not block verified registration and is reported", async () => {
  rememberPendingSignup(user.uid, { email: user.email, name: "Student", photoURL: "https://example.test/fallback.png" }, { name: "fake.png" });
  let record; const http = { get: async () => { if (!record) throw missing(); return { data: record }; }, post: async (_url, payload) => { record = payload; return { data: {} }; } };
  const result = await loadVerifiedAccount(options(http, { createIfMissing: true, uploadPhoto: async () => { throw new Error("offline"); } }));
  assert.equal(result.photoNotice, true); assert.equal(record.photoURL, "https://example.test/fallback.png");
});

test("network errors, absent setup consent and account switches never create an account", async () => {
  let posts = 0; const http = { get: async () => { throw missing(); }, post: async () => { posts++; } };
  await assert.rejects(() => loadVerifiedAccount(options(http)), /missing/);
  await assert.rejects(() => loadVerifiedAccount(options(http, { createIfMissing: true, isCurrent: () => false })), { code: "AUTH_ACCOUNT_CHANGED" });
  const offline = { get: async () => { throw new Error("offline"); }, post: async () => { posts++; } };
  await assert.rejects(() => loadVerifiedAccount(options(offline, { createIfMissing: true })), /offline/);
  assert.equal(posts, 0); clearPendingSignup(user.uid);
});
