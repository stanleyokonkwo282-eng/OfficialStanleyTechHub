import axios from "axios";
import {
  confirmPasswordReset,
  createUserWithEmailAndPassword,
  getAdditionalUserInfo,
  getRedirectResult,
  onAuthStateChanged,
  sendEmailVerification,
  sendPasswordResetEmail,
  signInWithEmailAndPassword,
  signInWithPopup,
  signInWithRedirect,
  signOut,
  updateProfile,
  verifyPasswordResetCode,
} from "firebase/auth";
import { createContext, useEffect, useState, useMemo, useCallback, useRef } from "react";
import { auth, provider, hasFirebaseConfig } from "../../firebase.config";
import { toast } from "react-toastify";
import { revokeCallPushForLogout } from "../utils/callPush";
import { authReturnSearch } from "../utils/authReturn";
import { loadVerifiedAccount } from "../utils/accountSetup";
import { readPendingSignup } from "../utils/pendingSignup";
import handleUpload from "../utils/ImageUploadApi";

const AuthContext = createContext(null);

const accountProfile = (firebaseUser, createIfMissing = false) => loadVerifiedAccount({
  http: axios, baseUrl: import.meta.env.VITE_BASE_URL, firebaseUser, createIfMissing,
  uploadPhoto: handleUpload, isCurrent: () => auth?.currentUser?.uid === firebaseUser.uid,
});
const snapshotFirebaseUser = (currentUser) => currentUser ? { ...currentUser, uid: currentUser.uid,
  email: currentUser.email, emailVerified: currentUser.emailVerified === true } : null;

const mergeMongoUser = (firebaseUser, dbUser) => {
  const profile = dbUser?.data || dbUser || {};
  return {
    ...firebaseUser,
    ...profile,
    email: firebaseUser.email,
    displayName: firebaseUser.displayName || profile.name || profile.displayName || firebaseUser.email,
    photoURL: firebaseUser.photoURL || profile.photoURL || profile.image || null,
    role: profile.role || "student",
  };
};

const markJustLoggedIn = () => {
  try { sessionStorage.setItem("chub_justLoggedIn", "true"); } catch { /* Optional session flag. */ }
};
const consumeJustLoggedIn = () => {
  try {
    const marked = sessionStorage.getItem("chub_justLoggedIn");
    if (marked) sessionStorage.removeItem("chub_justLoggedIn");
    return !!marked;
  } catch { return false; }
};

const AuthProvider = ({ children }) => {
  const [isUserLoading, setIsUserLoading] = useState(true);
  const [user, setUser] = useState(null);
  const [firebaseUser, setFirebaseUser] = useState(null);
  const [accountError, setAccountError] = useState("");
  const [accountMissing, setAccountMissing] = useState(false);
  // A slow response from signup/login must not overwrite a newer refresh or
  // another signed-in account's profile.
  const profileGeneration = useRef(0);

  const syncGoogleProfile = useCallback(async (currentUser, isNewFirebaseUser = false) => {
    if (!currentUser?.email || currentUser.emailVerified !== true) return;
    const requestGeneration = ++profileGeneration.current;
    try {
      const { profile, photoNotice } = await accountProfile(currentUser, isNewFirebaseUser);
      if (auth?.currentUser?.uid !== currentUser.uid || profileGeneration.current !== requestGeneration) return;
      setAccountError(""); setAccountMissing(false);
      setUser(mergeMongoUser(currentUser, profile));
      if (photoNotice) toast.warn("Your account is ready, but your selected photo could not be saved. Add it later in your profile.");
    } catch (error) {
      if (auth?.currentUser?.uid === currentUser.uid && profileGeneration.current === requestGeneration) {
        const missing = error?.response?.status === 404;
        setUser(null); setAccountMissing(missing);
        setAccountError(missing ? "We could not find an Academy profile for this email. If you have existing purchases or progress, contact support before creating a new profile." : "Could not load your Academy account. Please retry.");
      }
      throw error;
    }
  }, []);

  useEffect(() => {
    if (!auth || !hasFirebaseConfig) {
      setUser(null);
      setFirebaseUser(null);
      setIsUserLoading(false);
      return undefined;
    }

    const syncGoogleRedirect = async () => {
      try {
        const result = await getRedirectResult(auth);
        if (!result?.user?.email) return;
        await syncGoogleProfile(result.user, getAdditionalUserInfo(result)?.isNewUser === true);
      } catch (error) {
        console.error("Google redirect sync failed:", error);
      }
    };

    syncGoogleRedirect();

    let alive = true;
    let generation = 0;
    let lastUid = null;
    const unsubscribe = onAuthStateChanged(auth, async (currentUser) => {
      const requestGeneration = ++generation;
      const profileRequest = ++profileGeneration.current;
      const nextUid = currentUser?.uid || null;
      if (nextUid !== lastUid) {
        // Never keep the previous account or its live call on screen while a
        // new account's profile is loading.
        setUser(null);
        setAccountMissing(false);
        setIsUserLoading(!!currentUser);
      }
      lastUid = nextUid;
      setFirebaseUser(snapshotFirebaseUser(currentUser));
      if (currentUser && currentUser.emailVerified !== true) {
        // A Firebase session is not an Academy session until the email has
        // been verified. Do not fetch or create an email-matched profile yet.
        setUser(null); setAccountError(""); setAccountMissing(false); setIsUserLoading(false);
        return;
      }
      if (currentUser) {
        try {
          const { profile } = await accountProfile(currentUser);
          if (!alive || generation !== requestGeneration || auth.currentUser?.uid !== nextUid || profileGeneration.current !== profileRequest) return;
          const mergedUser = mergeMongoUser(currentUser, profile);
          setAccountError(""); setAccountMissing(false);
          setUser(mergedUser);

          // Notify admin about user login (once per session)
          if (consumeJustLoggedIn()) {
            try {
              await axios.post(
                `${import.meta.env.VITE_BASE_URL}/notifications/user-login`,
                {
                  name: mergedUser.displayName || mergedUser.name || currentUser.email,
                  email: currentUser.email,
                  phone: mergedUser.phone || "",
                  role: mergedUser.role || "student",
                  page: "dashboard",
                }
              );
            } catch (notifyErr) {
              console.error("Login notification failed:", notifyErr.message);
            }
          }
        } catch (error) {
          if (alive && generation === requestGeneration && auth.currentUser?.uid === nextUid && profileGeneration.current === profileRequest) {
            const missing = error?.response?.status === 404;
            setUser(null); setAccountMissing(missing);
            setAccountError(missing
              ? "We could not find an Academy profile for this email. If you have existing purchases or progress, contact support before creating a new profile."
              : "Could not load your Academy account. Please retry.");
          }
        } finally {
          if (alive && generation === requestGeneration && auth.currentUser?.uid === nextUid) setIsUserLoading(false);
        }
      } else {
        setUser(null);
        setAccountError(""); setAccountMissing(false);
        setIsUserLoading(false);
      }
    });
    return () => { alive = false; generation += 1; profileGeneration.current += 1; unsubscribe(); };
  }, [syncGoogleProfile]); // auth is stable and does not need to be a dependency

  const userSignup = (email, password) => {
    if (!auth || !hasFirebaseConfig) {
      return Promise.reject(new Error("Firebase authentication is not configured. Please set the VITE_FIREBASE_* environment variables."));
    }
    return createUserWithEmailAndPassword(auth, email, password);
  };

  const userLogin = (email, password) => {
    if (!auth || !hasFirebaseConfig) {
      return Promise.reject(new Error("Firebase authentication is not configured. Please set the VITE_FIREBASE_* environment variables."));
    }
    return signInWithEmailAndPassword(auth, email, password);
  };

  const loginWithGoogle = useCallback(async () => {
    if (!auth || !provider || !hasFirebaseConfig) {
      return Promise.reject(new Error("Google sign-in is unavailable because Firebase authentication is not configured."));
    }

    provider.setCustomParameters({
      prompt: "select_account",
    });

    // FIX (Google login not working): signInWithRedirect alone leaves the
    // user stranded whenever the redirect back is blocked (popup blockers,
    // in-app browsers, lost sessionStorage on Vercel preview deploys, or a
    // missing Authorized-domain entry). Try the popup first — it resolves
    // IN PLACE so onAuthStateChanged fires immediately — and only fall back
    // to full-page redirect when the popup is blocked/closed.
    try {
      const result = await signInWithPopup(auth, provider);
      if (result?.user?.email) {
        markJustLoggedIn();
        await syncGoogleProfile(result.user, getAdditionalUserInfo(result)?.isNewUser === true).catch((error) => {
          console.error("Google profile sync failed:", error?.message);
        });
      }
      return result;
    } catch (popupErr) {
      const code = popupErr?.code || "";
      // User closed the popup themselves — don't yank them into a redirect.
      if (code === "auth/popup-closed-by-user" || code === "auth/cancelled-popup-request") {
        throw popupErr;
      }
      // Popup blocked / not supported (mobile webviews, COOP restrictions) —
      // fall back to redirect, which always works with a full page load.
      if (
        code === "auth/popup-blocked" ||
        code === "auth/operation-not-supported-in-this-environment" ||
        code === "auth/unauthorized-domain"
      ) {
        markJustLoggedIn();
        return signInWithRedirect(auth, provider);
      }
      throw popupErr;
    }
  }, [syncGoogleProfile]);

  // FIX (reset links instantly "expired"): every call to
  // sendPasswordResetEmail INVALIDATES all previous oobCodes for that user.
  // Users were double-tapping "Forgot Password?" (or retrying after a slow
  // toast), so the first email's link was dead on arrival. This wrapper adds
  // a 60s client-side cooldown per email + routes the link back to OUR
  // /reset-password page (custom handler) so the code is verified with
  // verifyPasswordResetCode before being consumed.
  const sendResetEmail = async (rawEmail) => {
    if (!auth || !hasFirebaseConfig) {
      return Promise.reject(new Error("Firebase authentication is not configured."));
    }
    const email = String(rawEmail || "").trim().toLowerCase();
    if (!email) {
      const err = new Error("Please enter your email address first.");
      err.code = "auth/missing-email";
      throw err;
    }
    const cooldownKey = `chub_reset_cooldown_${email}`;
    let lastSent = 0;
    try { lastSent = Number(sessionStorage.getItem(cooldownKey) || 0); } catch { /* Storage is optional. */ }
    const elapsed = Date.now() - lastSent;
    if (lastSent && elapsed < 60000) {
      const wait = Math.ceil((60000 - elapsed) / 1000);
      const err = new Error(`A reset email was just sent. Please wait ${wait}s before requesting another — each new request cancels the previous link.`);
      err.code = "auth/too-many-requests";
      throw err;
    }
    const actionCodeSettings = {
      // Custom in-app handler: verifies the oobCode BEFORE consuming it, so
      // users get "invalid link, request a new one" instead of Firebase's
      // generic expired page, and the code can't be burnt by prefetchers.
      url: `${window.location.origin}/reset-password?email=${encodeURIComponent(email)}`,
      handleCodeInApp: true,
    };
    await sendPasswordResetEmail(auth, email, actionCodeSettings);
    try {
      sessionStorage.setItem(cooldownKey, String(Date.now()));
    } catch {
      /* storage unavailable — non-blocking */
    }
  };

  const verifyResetCode = (oobCode) => {
    if (!auth || !hasFirebaseConfig) {
      return Promise.reject(new Error("Firebase authentication is not configured."));
    }
    return verifyPasswordResetCode(auth, oobCode);
  };

  const confirmReset = (oobCode, newPassword) => {
    if (!auth || !hasFirebaseConfig) {
      return Promise.reject(new Error("Firebase authentication is not configured."));
    }
    return confirmPasswordReset(auth, oobCode, newPassword);
  };

  const updateUserProfile = (user, name, photoURL) => {
    if (!auth || !hasFirebaseConfig) {
      return Promise.reject(new Error("Firebase authentication is not configured."));
    }
    return updateProfile(user, {
      displayName: name,
      photoURL: photoURL || null,
    });
  };

  const reloadAuthUser = useCallback(async (options = {}) => {
    if (!auth?.currentUser) return null;
    const expectedUid = auth.currentUser.uid;
    const requestGeneration = ++profileGeneration.current;
    const current = () => auth?.currentUser?.uid === expectedUid && profileGeneration.current === requestGeneration;
    try {
      await auth.currentUser.reload();
      if (!current()) return null;
      const fresh = auth.currentUser;
      setFirebaseUser(snapshotFirebaseUser(fresh));
      if (fresh.emailVerified !== true) {
        setUser(null); setAccountError(""); setAccountMissing(false);
        return null;
      }
      // The cached ID token may still carry email_verified=false after the
      // user follows a link in another tab. Force a fresh signed claim.
      await fresh.getIdToken(true);
      if (!current()) return null;
      // A verified existing login must not silently create a replacement
      // profile if legacy records cannot be found. New signup details are a
      // same-tab indication, or the user can explicitly finish setup.
      const createIfMissing = options?.createIfMissing === true || !!readPendingSignup(fresh.uid, fresh.email);
      const { profile, photoNotice } = await accountProfile(fresh, createIfMissing);
      if (!current()) return null;
      const merged = mergeMongoUser(fresh, profile);
      setAccountError(""); setAccountMissing(false); setUser(merged);
      if (photoNotice) toast.warn("Your account is ready, but your selected photo could not be saved. Add it later in your profile.");
      return merged;
    } catch (err) {
      if (current()) {
        const missing = err?.response?.status === 404;
        setUser(null); setAccountMissing(missing);
        setAccountError(missing ? "We could not find an Academy profile for this email. If you have existing purchases or progress, contact support before creating a new profile." : "Could not finish loading your Academy account. Please retry.");
      }
      console.error("Failed to reload auth user:", err?.message);
      return null;
    }
  }, []);

  const sendVerificationEmail = useCallback(async () => {
    const current = auth?.currentUser;
    if (!current?.email) throw new Error("Please sign in first.");
    if (current.emailVerified === true) return { alreadyVerified: true };
    const key = `academy:verification-sent:${current.uid}`;
    let lastSent = 0;
    try { lastSent = Number(sessionStorage.getItem(key) || 0); } catch { /* Storage is optional. */ }
    if (lastSent && Date.now() - lastSent < 60000) {
      const error = new Error("A verification email was just sent. Please wait a minute before sending another.");
      error.code = "auth/too-many-requests";
      throw error;
    }
    await sendEmailVerification(current);
    try { sessionStorage.setItem(key, String(Date.now())); } catch { /* Storage is optional. */ }
    return { sent: true };
  }, []);

  const userLogout = useCallback(async (options = {}) => {
    const logoutUser = auth?.currentUser;
    const logoutUid = logoutUser?.uid || null;
    const sameAccount = () => !auth || (auth.currentUser?.uid || null) === logoutUid;
    // Stop media and signal the peer while this account can still authenticate.
    window.dispatchEvent(new Event("academy:signing-out"));
    // Revoke this browser's call-alert subscription before signing out, but
    // never let a sleeping backend or device block logout for more than 800ms.
    try {
      await Promise.race([
        revokeCallPushForLogout(logoutUser, () => !!logoutUid && sameAccount()).catch(() => {}),
        new Promise((resolve) => setTimeout(resolve, 800)),
      ]);
    } catch { /* logout still proceeds */ }
    // Another tab or sign-in may have changed Firebase users while cleanup was
    // waiting. Never sign out or redirect that newer account on the old request.
    if (!sameAccount()) return undefined;
    try {
      if (auth && hasFirebaseConfig) {
        await signOut(auth);
      }
    } catch (signOutErr) {
      console.error("Firebase signOut failed:", signOutErr.message);
      throw signOutErr;
    }
    if (auth?.currentUser && auth.currentUser.uid !== logoutUid) return undefined;

    // Best-effort admin notification — FIRE-AND-FORGET. Never awaited, so it
    // can never delay logout; keepalive:true tells the browser not to cancel
    // the request when we hard-redirect below.
    if (user?.email && import.meta.env.VITE_BASE_URL) {
      try {
        fetch(`${import.meta.env.VITE_BASE_URL}/notifications/user-logout`, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            name: user.displayName || user.name || user.email,
            email: user.email,
            phone: user.phone || "",
            role: user.role || "student",
          }),
          keepalive: true,
        }).catch(() => undefined);
      } catch (notifyErr) {
        console.error("Logout notification failed:", notifyErr.message);
      }
    }

    // Hard reload guarantees all React caches (auth context, react-query) reset,
    // so no UI ever remains "logged in" after logout.
    if (!window.location.pathname.startsWith("/login")) {
      // Preserve payment-return paths even if sessionStorage is unavailable.
      window.location.href = `/login${authReturnSearch(options?.returnTo)}`;
    }
    return undefined;
  }, [user]);

  const authInfo = useMemo(
    () => ({
      user,
      setUser,
      firebaseUser,
      isUserLoading,
      accountError,
      accountMissing,
      userSignup,
      userLogin,
      userLogout,
      loginWithGoogle,
      updateUserProfile,
      reloadAuthUser,
      sendVerificationEmail,
      sendResetEmail,
      verifyResetCode,
      confirmReset,
    }),
    [user, firebaseUser, isUserLoading, accountError, accountMissing, userLogout, reloadAuthUser, sendVerificationEmail, loginWithGoogle]
  );

  return (
    <AuthContext.Provider value={authInfo}>
      {children}
    </AuthContext.Provider>
  );
};

export { AuthContext, AuthProvider };