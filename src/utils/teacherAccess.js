// Prefer the backend's effective access decision. A paid record can expire or
// change between the server's separate reads, so only display it as active if
// the returned subscription is still active. Admin grants need no paid record.
export function readTeacherAccess(access, subscription, now = Date.now()) {
  const end = subscription?.endDate ? new Date(subscription.endDate).getTime() : NaN;
  const activeRecord = subscription?.status === "active" && Number.isFinite(end) && end > now;
  if (access) {
    if (access.active !== true) return { active: false, isFreeGrant: false };
    if (access.source === "admin_grant") return { active: true, isFreeGrant: true };
    if (access.source === "subscription") return { active: activeRecord, isFreeGrant: false };
    return { active: false, isFreeGrant: false };
  }
  // Compatibility with a backend deployment that predates teacherAccess.
  const isFreeGrant = !!activeRecord && subscription?.amount === 0 && String(subscription?.paystackReference || "").startsWith("ADMIN-FREE-");
  return { active: !!activeRecord, isFreeGrant };
}

// Never suggest another checkout when an unexpired subscription is already on
// record or an administrator explicitly rejected teacher access.
export function needsTeacherReview(access, subscription, status, now = Date.now()) {
  if (readTeacherAccess(access, subscription, now).active) return false;
  if (access?.reviewRequired === true || status === "rejected") return true;
  const recordedPlan = readTeacherAccess(null, subscription, now).active &&
    !String(subscription?.paystackReference || "").startsWith("ADMIN-FREE-");
  return !!access && recordedPlan;
}
