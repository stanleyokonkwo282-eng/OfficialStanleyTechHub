import { fetchOwnAccountProfile, registerVerifiedAccount } from "./accountProfile.js";
import { clearPendingSignup, clearPendingSignupPhoto, pendingSignupPhoto, readPendingSignup, rememberPendingSignup } from "./pendingSignup.js";
import { readReferralAttribution } from "./referralAttribution.js";

// Coalesce same-tab account creation while auth state and a verification
// button are updating at the same time. Backend registration is also
// idempotent across separate tabs.
const creations = new Map();
const stillCurrent = (isCurrent) => {
  if (!isCurrent()) {
    const error = new Error("The signed-in account changed. Please try again.");
    error.code = "AUTH_ACCOUNT_CHANGED";
    throw error;
  }
};

export async function loadVerifiedAccount({ http, baseUrl, firebaseUser, createIfMissing = false, uploadPhoto, isCurrent = () => true }) {
  const uid = firebaseUser?.uid;
  if (!uid || firebaseUser?.emailVerified !== true) {
    const error = new Error("Verify your email before accessing your account.");
    error.code = "EMAIL_VERIFICATION_REQUIRED";
    throw error;
  }
  try {
    const profile = await fetchOwnAccountProfile(http, baseUrl, firebaseUser);
    stillCurrent(isCurrent);
    clearPendingSignup(uid);
    return { profile, photoNotice: false };
  } catch (error) {
    if (error?.response?.status !== 404 || !createIfMissing) throw error;
  }
  if (creations.has(uid)) return creations.get(uid);
  const task = (async () => {
    stillCurrent(isCurrent);
    // Another request or tab may have completed the account in the meantime.
    try {
      const profile = await fetchOwnAccountProfile(http, baseUrl, firebaseUser);
      stillCurrent(isCurrent);
      clearPendingSignup(uid);
      return { profile, photoNotice: false };
    } catch (error) {
      if (error?.response?.status !== 404) throw error;
    }
    const pending = readPendingSignup(uid, firebaseUser.email);
    let photoNotice = false;
    let photoURL = pending?.photoURL || firebaseUser.photoURL || "";
    if (pending?.photoWasSelected) {
      const photo = pendingSignupPhoto(uid);
      if (photo && uploadPhoto) {
        try {
          stillCurrent(isCurrent);
          photoURL = await uploadPhoto(photo, firebaseUser);
          stillCurrent(isCurrent);
          clearPendingSignupPhoto(uid);
          rememberPendingSignup(uid, { ...pending, photoURL, photoWasSelected: false });
        } catch (error) {
          if (error?.code === "AUTH_ACCOUNT_CHANGED") throw error;
          photoNotice = true;
        }
      } else photoNotice = true;
    }
    stillCurrent(isCurrent);
    const activeReferral = readReferralAttribution();
    const signupDetails = {
      ...(pending || {}),
      photoURL,
      referralCode: pending?.referralCode || activeReferral?.referralCode || "",
      referralToken: pending?.referralToken || activeReferral?.token || "",
    };
    await registerVerifiedAccount(http, baseUrl, firebaseUser, signupDetails);
    stillCurrent(isCurrent);
    const profile = await fetchOwnAccountProfile(http, baseUrl, firebaseUser);
    stillCurrent(isCurrent);
    clearPendingSignup(uid);
    return { profile, photoNotice };
  })();
  creations.set(uid, task);
  try { return await task; }
  finally { if (creations.get(uid) === task) creations.delete(uid); }
}
