import test from "node:test";
import assert from "node:assert/strict";
import { needsTeacherReview, readTeacherAccess } from "../src/utils/teacherAccess.js";

const now = Date.parse("2026-01-01T00:00:00Z");
const paid = { status: "active", endDate: "2026-02-01T00:00:00Z", amount: 12500, paystackReference: "SUB-paid" };

test("an effective administrator grant needs no paid subscription and has no expiry", () => {
  assert.deepEqual(readTeacherAccess({ active: true, source: "admin_grant" }, null, now), { active: true, isFreeGrant: true });
  assert.deepEqual(readTeacherAccess({ active: false, source: "admin_grant" }, paid, now), { active: false, isFreeGrant: false });
});

test("effective paid access is only displayed with a valid unexpired active paid record", () => {
  const access = { active: true, source: "subscription" };
  assert.equal(readTeacherAccess(access, paid, now).active, true);
  assert.equal(readTeacherAccess(access, null, now).active, false);
  assert.equal(readTeacherAccess(access, { ...paid, status: "cancelled" }, now).active, false);
  assert.equal(readTeacherAccess(access, { ...paid, endDate: "2025-01-01" }, now).active, false);
  assert.equal(readTeacherAccess(access, { ...paid, endDate: "invalid" }, now).active, false);
  assert.equal(readTeacherAccess({ active: true, source: "unknown" }, paid, now).active, false);
});

test("old backend responses retain expiry checks and identify historical free grants", () => {
  assert.deepEqual(readTeacherAccess(null, paid, now), { active: true, isFreeGrant: false });
  assert.deepEqual(readTeacherAccess(null, { ...paid, amount: 0, paystackReference: "ADMIN-FREE-old" }, now), { active: true, isFreeGrant: true });
  assert.deepEqual(readTeacherAccess(null, { ...paid, endDate: "2025-01-01" }, now), { active: false, isFreeGrant: false });
});

test("recorded payments and explicit rejections require review rather than another payment", () => {
  assert.equal(needsTeacherReview({ active: false, source: null }, paid, "pending", now), true);
  assert.equal(needsTeacherReview({ active: false, source: null }, null, "rejected", now), true);
  assert.equal(needsTeacherReview({ active: false, source: null, reviewRequired: true }, null, "pending", now), true);
  assert.equal(needsTeacherReview({ active: false, source: null, reviewRequired: false }, null, "pending", now), false);
  assert.equal(needsTeacherReview({ active: false, source: null }, { ...paid, endDate: "2025-01-01" }, "approved", now), false);
  assert.equal(needsTeacherReview({ active: false, source: null }, { ...paid, paystackReference: "ADMIN-FREE-old", amount: 0 }, "pending", now), false);
  assert.equal(needsTeacherReview({ active: true, source: "admin_grant" }, paid, "approved", now), false);
  assert.equal(needsTeacherReview({ active: true, source: "subscription" }, paid, "approved", now), false);
});
