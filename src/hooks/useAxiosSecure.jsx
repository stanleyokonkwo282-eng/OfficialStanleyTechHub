import axios from "axios";
import { auth } from "../../firebase.config";
import { authReturnSearch, rememberAuthReturnPath } from "../utils/authReturn";

const axiosSecure = axios.create({
  baseURL: import.meta.env.VITE_BASE_URL,
  timeout: 15000,
});

// Attach the freshest Firebase ID token directly from the SDK on every
// request. Using auth.currentUser (Firebase's live object) instead of
// React state avoids any race where React hasn't re-rendered yet.
axiosSecure.interceptors.request.use(
  async (config) => {
    const currentUser = auth?.currentUser;
    // A response from an old account must never redirect or sign out a new one.
    config._requestAuthUid = currentUser?.uid || null;
    if (currentUser) {
      try {
        const token = await currentUser.getIdToken();
        config.headers.Authorization = `Bearer ${token}`;
      } catch (err) {
        console.error("Failed to get ID token", err);
      }
    }
    return config;
  },
  (error) => Promise.reject(error)
);

axiosSecure.interceptors.response.use(
  (res) => res,
  async (error) => {
    const status = error?.response?.status;
    const originalRequest = error.config;
    if (auth && originalRequest && Object.prototype.hasOwnProperty.call(originalRequest, "_requestAuthUid") &&
        (auth.currentUser?.uid || null) !== originalRequest._requestAuthUid) {
      return Promise.reject(error);
    }

    if (status === 403) {
      const code = error?.response?.data?.code;
      if (code === "EMAIL_VERIFICATION_REQUIRED") {
        if (!window.location.pathname.startsWith("/verify-email")) {
          const path = `${window.location.pathname}${window.location.search}${window.location.hash}`;
          rememberAuthReturnPath(path);
          window.location.assign(`/verify-email${authReturnSearch(path)}`);
        }
        return Promise.reject(error);
      }
      if (code === "FORUM_ACCESS_REQUIRED") {
        window.dispatchEvent(new Event("academy:forum-access-changed"));
        return Promise.reject(error);
      }
      // A locked recipient is not an authorization failure for the sender.
      if (code === "FORUM_RECIPIENT_LOCKED") return Promise.reject(error);
      if (!originalRequest?.skipAuthRedirect) window.location.href = "/unauthorized";
      return Promise.reject(error);
    }

    // On 401, try ONE forced token refresh + retry before giving up.
    // This protects against a token being momentarily stale or missing
    // right after a fresh login or page reload.
    // CRITICAL: never redirect to /login for requests that ARE the login
    // flow itself (GET /users/:email profile merge) — that creates an
    // infinite login → 401 → logout → login loop on a cold backend.
    // Just reject so the Login page can still succeed with the Firebase user.
    if (status === 401 && originalRequest && !originalRequest._retry) {
      const url = String(originalRequest.url || "");
      const isLoginProfileFetch =
        url.includes("/users/") || url.includes("/notifications/user-login");
      if (isLoginProfileFetch) {
        return Promise.reject(error);
      }
      originalRequest._retry = true;
      const currentUser = auth?.currentUser;
      if (currentUser) {
        try {
          const freshToken = await currentUser.getIdToken(true);
          if (auth?.currentUser?.uid !== currentUser.uid) return Promise.reject(error);
          originalRequest.headers.Authorization = `Bearer ${freshToken}`;
          return axiosSecure(originalRequest);
        } catch (refreshErr) {
          console.error("Token refresh failed:", refreshErr.message);
        }
      }
      // If authentication changed during the refresh attempt, leave the new
      // session alone instead of signing it out for an old request's failure.
      if (auth && (auth.currentUser?.uid || null) !== originalRequest._requestAuthUid) return Promise.reject(error);
      // Payment-return and recovery screens must keep their reference visible
      // even if the session is temporarily unavailable.
      if (originalRequest.skipAuthRedirect) return Promise.reject(error);
      // Refresh failed, or there's genuinely no user — real logout.
      // Guard `auth` (it is null when VITE_FIREBASE_* env vars are missing).
      if (auth) {
        await auth.signOut().catch(() => {});
      }
      if (!window.location.pathname.startsWith("/login")) {
        window.location.href = "/login";
      }
      return Promise.reject(error);
    }

    return Promise.reject(error);
  }
);

const useAxiosSecure = () => axiosSecure;

export default useAxiosSecure;