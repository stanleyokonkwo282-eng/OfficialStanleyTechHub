import { test } from "node:test";
import assert from "node:assert/strict";
import {
  findResumeLesson,
  getResumePosition,
  shouldPersistVideoProgress,
  shouldSeekToResume,
} from "../src/utils/videoResume.js";

test("resume lookup selects the saved lesson by ID", () => {
  const lessons = [{ _id: "lesson-a" }, { _id: "lesson-b" }];
  assert.equal(findResumeLesson(lessons, { lessonId: "lesson-b" }), lessons[1]);
  assert.equal(findResumeLesson(lessons, { lessonId: "missing" }), null);
  assert.equal(findResumeLesson(lessons, null), null);
});

test("resume position uses the server position only for the matching lesson", () => {
  assert.equal(
    getResumePosition({ lessonId: "lesson-a", lastPosition: 83 }, { _id: "lesson-a", lastWatchedTime: 10 }),
    83,
  );
  assert.equal(
    getResumePosition({ lessonId: "lesson-a", lastPosition: 83 }, { _id: "lesson-b", lastWatchedTime: 12 }),
    12,
  );
  assert.equal(getResumePosition(null, { _id: "lesson-a" }), 0);
});

test("resume seeking avoids a redundant seek when already at the saved position", () => {
  assert.equal(shouldSeekToResume(0, 90), true);
  assert.equal(shouldSeekToResume(88, 90), false);
  assert.equal(shouldSeekToResume(20, 90), true);
  assert.equal(shouldSeekToResume(0, 0), false);
});

test("progress persistence uses elapsed time instead of exact video-second boundaries", () => {
  assert.equal(shouldPersistVideoProgress(6, 1000, 6000), true);
  assert.equal(shouldPersistVideoProgress(6, 1000, 5999), false);
  assert.equal(shouldPersistVideoProgress(0, 1000, 8000), false);
});
