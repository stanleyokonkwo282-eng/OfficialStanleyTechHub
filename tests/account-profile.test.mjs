import { test } from "node:test";
import assert from "node:assert/strict";
import { fetchOwnAccountProfile, registerGoogleAccount, registerVerifiedAccount } from "../src/utils/accountProfile.js";

const firebaseUser = {
  email: "person+tag@example.test", emailVerified: true, displayName: "Example", photoURL: "https://example.test/photo.png",
  getIdToken: async () => "fake-firebase-token",
};

test("profile loading uses the initiating Firebase token and an encoded own-account URL", async () => {
  let request;
  const http = { get: async (...args) => { request = args; return { data: { role: "teacher", points: 12 } }; } };
  const result = await fetchOwnAccountProfile(http, "https://api.example.test/api", firebaseUser);
  assert.equal(request[0], "https://api.example.test/api/users/person%2Btag%40example.test");
  assert.equal(request[1].headers.Authorization, "Bearer fake-firebase-token");
  assert.equal(request[1].timeout, 20000);
  assert.deepEqual(result, { role: "teacher", points: 12 });
});

test("Google registration sends a bearer token with the same Firebase account's email", async () => {
  let request;
  const http = { post: async (...args) => { request = args; return { data: { message: "ok" } }; } };
  await registerGoogleAccount(http, "https://api.example.test/api", firebaseUser);
  assert.equal(request[0], "https://api.example.test/api/users");
  assert.equal(request[1].email, firebaseUser.email);
  assert.equal(request[2].headers.Authorization, "Bearer fake-firebase-token");
});

test("missing identity, token failures and missing tokens never make an anonymous request", async () => {
  let calls = 0;
  const http = { get: async () => { calls++; }, post: async () => { calls++; } };
  await assert.rejects(() => fetchOwnAccountProfile(http, "https://api.example.test", null));
  await assert.rejects(() => registerGoogleAccount(http, "https://api.example.test", { email: "a@example.test" }));
  await assert.rejects(() => fetchOwnAccountProfile(http, "https://api.example.test", { ...firebaseUser, getIdToken: async () => "" }));
  await assert.rejects(() => registerGoogleAccount(http, "https://api.example.test", { ...firebaseUser, getIdToken: async () => { throw new Error("offline"); } }));
  assert.equal(calls, 0);
});

test("unverified email never sends a protected profile or registration request", async () => {
  let calls = 0;
  const http = { get: async () => { calls++; }, post: async () => { calls++; } };
  const unverified = { ...firebaseUser, emailVerified: false };
  await assert.rejects(() => fetchOwnAccountProfile(http, "https://api.example.test", unverified), { code: "EMAIL_VERIFICATION_REQUIRED" });
  await assert.rejects(() => registerVerifiedAccount(http, "https://api.example.test", unverified), { code: "EMAIL_VERIFICATION_REQUIRED" });
  assert.equal(calls, 0);
});

test("registration uses the verified token's email and retains safe signup details", async () => {
  let request;
  const http = { post: async (...args) => { request = args; return { data: {} }; } };
  await registerVerifiedAccount(http, "https://api.example.test", firebaseUser,
    { email: "other@example.test", name: "Student", phone: "01234", bio: "Example", referralCode: "SYNTHETIC", role: "admin" });
  assert.equal(request[1].email, firebaseUser.email); assert.equal(request[1].name, "Student");
  assert.equal(request[1].phone, "01234"); assert.equal(request[1].referralCode, "SYNTHETIC");
  assert.equal(request[1].role, undefined);
});

test("a server error does not trigger an unauthenticated fallback", async () => {
  let calls = 0;
  const http = { get: async () => { calls++; throw new Error("request failed"); } };
  await assert.rejects(() => fetchOwnAccountProfile(http, "https://api.example.test", firebaseUser));
  assert.equal(calls, 1);
});
