export function findResumeLesson(lessons, resumeState) {
  if (!Array.isArray(lessons) || resumeState?.lessonId == null) return null;
  const resumeLessonId = String(resumeState.lessonId);
  return lessons.find((lesson) => lesson?._id != null && String(lesson._id) === resumeLessonId) || null;
}

export function getResumePosition(resumeState, lesson) {
  if (!lesson?._id) return 0;

  const isSameLesson = resumeState?.lessonId != null && String(resumeState.lessonId) === String(lesson._id);
  const savedPosition = Number(resumeState?.lastPosition);
  if (isSameLesson && Number.isFinite(savedPosition) && savedPosition > 0) return savedPosition;

  const lessonPosition = Number(lesson.lastWatchedTime);
  return Number.isFinite(lessonPosition) && lessonPosition > 0 ? lessonPosition : 0;
}

export function shouldSeekToResume(currentTime, resumePosition, toleranceSeconds = 2) {
  const current = Number(currentTime);
  const target = Number(resumePosition);
  const tolerance = Math.max(0, Number(toleranceSeconds) || 0);
  return Number.isFinite(current) && Number.isFinite(target) && target > 0 && current + tolerance < target;
}

export function shouldPersistVideoProgress(currentTime, lastSavedAt, now, intervalMs = 5000) {
  const current = Number(currentTime);
  const previousSave = Number(lastSavedAt);
  const currentTimeMs = Number(now);
  const interval = Number(intervalMs);
  return Number.isFinite(current) && current > 0
    && Number.isFinite(previousSave) && Number.isFinite(currentTimeMs)
    && currentTimeMs - previousSave >= interval;
}
