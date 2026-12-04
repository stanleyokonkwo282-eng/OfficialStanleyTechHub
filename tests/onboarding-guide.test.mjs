import assert from "node:assert/strict";
import { existsSync } from "node:fs";
import test from "node:test";
import {
  buildGuideSteps,
  canPlayGuideNarration,
  getGreetingKind,
  getOnboardingStorageKey,
  GUIDE_AUDIO,
  GUIDE_MUTE_STORAGE_KEY,
  ONBOARDING_DAY_MS,
  shouldAutoPlayGuideNarration,
} from "../src/data/onboardingGuide.js";

const step = (steps, id) => steps.find((item) => item.id === id);

test("welcome greets first visits, then only returns after a full missed day", () => {
  const now = 2_000_000_000_000;
  assert.equal(getGreetingKind(null, now), "first");
  assert.equal(getGreetingKind("not-a-time", now), "first");
  assert.equal(getGreetingKind(now - ONBOARDING_DAY_MS + 1, now), null);
  assert.equal(getGreetingKind(now - ONBOARDING_DAY_MS, now), "returning");
  assert.equal(getGreetingKind(now + 60_000, now), null);
});

test("onboarding visit keys keep each account identity separate", () => {
  assert.notEqual(getOnboardingStorageKey("account-a"), getOnboardingStorageKey("account-b"));
  assert.match(getOnboardingStorageKey("account/a"), /account%2Fa/);
});

test("learner path accurately describes per-course Paystack enrollment", () => {
  const steps = buildGuideSteps("student", null);
  assert.deepEqual(steps.map((item) => item.id), [
    "welcome",
    "account",
    "student-browse",
    "student-enroll",
    "student-dashboard",
  ]);
  assert.equal(step(steps, "account").path, "/signup");
  assert.equal(step(steps, "student-browse").path, "/courses");
  assert.match(step(steps, "student-browse").body, /email-verified account/i);
  assert.match(step(steps, "student-enroll").body, /per course/i);
  assert.match(step(steps, "student-enroll").body, /does not currently offer a student subscription/i);
  assert.match(step(steps, "student-enroll").body, /Paystack/i);
});

test("teacher path uses existing plans and role-appropriate destinations", () => {
  const guestSteps = buildGuideSteps("teacher", null);
  const teacherSteps = buildGuideSteps("teacher", { role: "teacher" });
  const plan = step(guestSteps, "teacher-plan").body;

  assert.match(plan, /₦12,500/);
  assert.match(plan, /₦33,750/);
  assert.match(plan, /₦135,000/);
  assert.match(plan, /manual/i);
  assert.equal(step(guestSteps, "teacher-application").path, "/signup");
  assert.equal(step(teacherSteps, "teacher-application").path, "/become-teacher");
  assert.equal(step(teacherSteps, "teacher-course").path, "/dashboard/courses/add");
  assert.equal(step(teacherSteps, "teacher-storefront").path, "/dashboard/referrals");
  assert.match(step(teacherSteps, "teacher-course").body, /YouTube/i);
  assert.match(step(teacherSteps, "teacher-course").body, /10 MB/);
  assert.match(step(teacherSteps, "teacher-storefront").body, /approval/i);
});

test("guide mute blocks manual and automatic narration", () => {
  assert.equal(GUIDE_MUTE_STORAGE_KEY, "chub_onboarding_muted_v1");
  assert.equal(canPlayGuideNarration(false), true);
  assert.equal(canPlayGuideNarration(true), false);

  const autoTour = { isOpen: true, mode: "tour", autoNarration: true, isMuted: false };
  assert.equal(shouldAutoPlayGuideNarration(autoTour), true);
  assert.equal(shouldAutoPlayGuideNarration({ ...autoTour, isMuted: true }), false);
  assert.equal(shouldAutoPlayGuideNarration({ ...autoTour, isOpen: false }), false);
});

test("every voice-narrated step has its static audio asset", () => {
  for (const source of Object.values(GUIDE_AUDIO)) {
    assert.ok(existsSync(new URL(`../public${source}`, import.meta.url)), `Missing narration: ${source}`);
  }
});
