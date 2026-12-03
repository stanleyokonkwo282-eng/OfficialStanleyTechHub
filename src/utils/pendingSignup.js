// Keep only non-password signup details until the verified account is created.
// sessionStorage survives a same-tab verification round trip; a selected File
// stays in memory only, so it may need to be reselected after a full reload.
const PREFIX = "academy:pending-signup:";
const details = new Map();
const photos = new Map();
const keyFor = (uid) => `${PREFIX}${uid}`;

export function rememberPendingSignup(uid, data, photoFile = null) {
  if (!uid) return;
  const safe = {
    email: String(data?.email || "").trim().toLowerCase(),
    name: String(data?.name || ""),
    phone: String(data?.phone || ""),
    bio: String(data?.bio || ""),
    photoURL: String(data?.photoURL || ""),
    referralCode: String(data?.referralCode || ""),
    referralToken: String(data?.referralToken || ""),
    photoWasSelected: Boolean(photoFile || data?.photoWasSelected),
  };
  details.set(uid, safe);
  if (photoFile) photos.set(uid, photoFile);
  try { sessionStorage.setItem(keyFor(uid), JSON.stringify(safe)); } catch { /* Same-tab memory remains available. */ }
}

export function readPendingSignup(uid, email) {
  if (!uid) return null;
  let saved = details.get(uid);
  if (!saved) {
    try { saved = JSON.parse(sessionStorage.getItem(keyFor(uid)) || "null"); } catch { return null; }
  }
  const expected = String(email || "").trim().toLowerCase();
  if (!saved || !expected || saved.email !== expected) return null;
  return saved;
}

export function pendingSignupPhoto(uid) {
  return photos.get(uid) || null;
}

export function clearPendingSignupPhoto(uid) {
  photos.delete(uid);
}

export function clearPendingSignup(uid) {
  details.delete(uid);
  photos.delete(uid);
  try { sessionStorage.removeItem(keyFor(uid)); } catch { /* Storage is optional. */ }
}
