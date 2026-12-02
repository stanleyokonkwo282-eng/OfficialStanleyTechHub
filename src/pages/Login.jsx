import { useMutation } from "@tanstack/react-query";
import { useEffect, useState } from "react";
import { useForm } from "react-hook-form";
import { FaCheckCircle, FaEye, FaEyeSlash, FaLock, FaUser } from "react-icons/fa";
import { Link, Navigate, useLocation, useNavigate } from "react-router";
import { toast } from "react-toastify";
import { motion } from "framer-motion";
import GoogleLogo from "../assets/icons/google.svg";
import HeadTag from "../components/common/HeadTag";
import LoaderDotted from "../components/common/LoaderSpinner";
import useAuth from "../hooks/useAuth";
import { canUse } from "../utils/cookieConsent";
import { authReturnFromSearch, authReturnSearch, clearAuthReturnPath, readAuthReturnPath, rememberAuthReturnPath, safeAuthReturnPath } from "../utils/authReturn";

const rememberedEmail = () => {
  try { return canUse("preferences") ? localStorage.getItem("chub_remember_email") || "" : ""; }
  catch { return ""; }
};
const markJustLoggedIn = () => {
  try { sessionStorage.setItem("chub_justLoggedIn", "true"); } catch { /* Storage is optional. */ }
};

const getFriendlyAuthError = (error) => {
  const code = error?.code || "";
  // PERMISSION_DENIED / API_KEY_HTTP_REFERRER_BLOCKED: the Firebase project's
  // API key has "Restrict keys to specific website domains" enabled, and the
  // calling referrer is not in the allow-list. This is what produces the raw
  // "Requests from referer … are blocked." 403 on the Firebase reset page.
  if (
    code.includes("referrer") ||
    code === "auth/api-key-header-not-found" ||
    (error?.message || "").includes("Requests from referer")
  ) {
    return "Firebase key restriction is blocking this action (HTTP referrer not allowed). Fix in Firebase Console → Project Settings → Your API Key → add your exact site domain. Contact support if you can't access it.";
  }
  const map = {
    "auth/invalid-email": "That email address doesn't look right. Please check it and try again.",
    "auth/missing-email": "Please enter your email address.",
    "auth/missing-password": "Please enter your password.",
    "auth/user-not-found": "No account found with this email. Please check it or create a new account below.",
    "auth/wrong-password": "Incorrect password. Please try again or use “Forgot Password?”.",
    // Firebase v9+ returns this single code for BOTH wrong-email and wrong-password
    // (to prevent account enumeration). This is the #1 cause of generic "Login failed."
    "auth/invalid-credential":
      "Email or password is incorrect. Double-check both, or reset your password via “Forgot Password?”.",
    "auth/invalid-login-credentials": "Email or password is incorrect. Please try again.",
    "auth/user-disabled": "This account has been disabled. Please contact support@creatorshubacademy.com.",
    "auth/too-many-requests":
      "Too many attempts — your account is temporarily locked. Wait a few minutes or reset your password.",
    "auth/network-request-failed":
      "Network error. Check your internet connection and try again. (Backend may be waking up — wait ~30s and retry.)",
    "auth/operation-not-allowed":
      "This sign-in method isn't enabled for this app. Please contact support (Google/Email must be enabled in Firebase Console → Authentication → Sign-in method).",
    "auth/admin-restricted-operation": "This sign-in method is restricted. Please contact support.",
    "auth/invalid-action-code": "This reset/verification link is invalid or already used. Request a fresh one.",
    "auth/expired-action-code": "This reset/verification link has expired. Request a fresh one.",
    "auth/popup-blocked": "Popup blocked. Please allow popups and try Google sign-in again.",
    "auth/popup-closed-by-user": "Google sign-in was closed before finishing. Please try again.",
    "auth/cancelled-popup-request": "Only one sign-in popup at a time. Please try again.",
    "auth/unauthorized-domain": "This domain is not authorized for sign-in. Please contact support.",
  };
  if (map[code]) return map[code];
  if (error?.message?.includes("Firebase authentication is not configured")) {
    return "Login service is temporarily unavailable (missing server config). Please try again later or contact support.";
  }
  return "Login failed. If you just registered, wait a few seconds and retry — or use “Forgot Password?” to reset.";
};

const _legacyErrorMap = {
  "auth/invalid-email": "Invalid email address.",
  "auth/user-not-found": "No account found with this email.",
  "auth/wrong-password": "Incorrect password.",
  "auth/invalid-credential": "Email or password is incorrect.",
  "auth/too-many-requests": "Too many attempts. Try again later.",
};
void _legacyErrorMap;

export default function Login() {
  const { user, firebaseUser: authSession, isUserLoading, userLogin, loginWithGoogle, reloadAuthUser, sendResetEmail } =
    useAuth();
  const navigate = useNavigate();
  const location = useLocation();
  const returnPath = safeAuthReturnPath(location.state?.from) || authReturnFromSearch(location.search) || readAuthReturnPath();

  // onAuthStateChanged can finish before the login mutation's onSuccess. Use
  // the preserved destination even in that case, then discard the fallback.
  useEffect(() => { if (user) clearAuthReturnPath(); }, [user]);

  const {
    register,
    handleSubmit,
    getValues,
    formState: { errors },
  } = useForm({
    defaultValues: {
      email: rememberedEmail(),
      rememberMe: Boolean(rememberedEmail()),
    },
  });
  const [showPassword, setShowPassword] = useState(false);

  const loginMutation = useMutation({
    mutationFn: async (data) => {
      const email = String(data.email || "").trim().toLowerCase();
      const password = String(data.password || "");
      if (!email) throw { code: "auth/missing-email" };
      if (!password) throw { code: "auth/missing-password" };
      const userCredential = await userLogin(email, password);
      return userCredential.user;
    },
    onSuccess: async (firebaseUser, variables) => {
      markJustLoggedIn();
      // “Remember me” — only persisted with preferences consent.
      try {
        if (!canUse("preferences")) {
          localStorage.removeItem("chub_remember_email");
        } else if (variables?.rememberMe && firebaseUser?.email) {
          localStorage.setItem("chub_remember_email", String(firebaseUser.email).toLowerCase());
        } else {
          localStorage.removeItem("chub_remember_email");
        }
      } catch {
        /* storage unavailable — non-blocking */
      }
      if (firebaseUser.emailVerified !== true) {
        rememberAuthReturnPath(returnPath);
        navigate({ pathname: "/verify-email", search: authReturnSearch(returnPath) }, { replace: true });
        return;
      }
      const account = await reloadAuthUser();
      if (!account) {
        rememberAuthReturnPath(returnPath);
        navigate({ pathname: "/verify-email", search: authReturnSearch(returnPath) }, { replace: true });
        return;
      }
      const displayName = firebaseUser?.displayName || firebaseUser?.email?.split("@")[0] || "there";
      toast.success(`Welcome back, ${displayName}! 👋 Your dashboard is ready.`, {
        autoClose: 5000,
      });
      clearAuthReturnPath();
      navigate(returnPath || "/dashboard", { state: location.state });
    },
    onError: (error) => {
      const message = getFriendlyAuthError(error);
      toast.error(message, { autoClose: 6000 });
      console.error("[Login failed]", error?.code, error?.message, error);
    },
  });

  const googleLoginMutation = useMutation({
    mutationFn: async () => {
      // A full-page Google redirect can discard router state. Store only a
      // same-origin return path, and clear it if the attempt fails.
      rememberAuthReturnPath(returnPath);
      // Popup-first (see AuthProvider): resolves in place for most users.
      // Returns a redirect promise only when popups are blocked — in that
      // case the page navigates away and onAuthStateChanged completes login.
      const result = await loginWithGoogle();
      return result;
    },
    onSuccess: async (result) => {
      // Redirect fallback: page is about to navigate away — just inform.
      if (result && typeof result.catch === "function") return;
      if (result?.user) {
        if (result.user.emailVerified !== true) {
          rememberAuthReturnPath(returnPath);
          navigate({ pathname: "/verify-email", search: authReturnSearch(returnPath) }, { replace: true });
          return;
        }
        const account = await reloadAuthUser();
        if (!account) {
          rememberAuthReturnPath(returnPath);
          navigate({ pathname: "/verify-email", search: authReturnSearch(returnPath) }, { replace: true });
          return;
        }
        clearAuthReturnPath();
        toast.success(`Welcome${result.user.displayName ? `, ${result.user.displayName}` : ""}! 👋`);
        navigate(returnPath || "/dashboard");
        return;
      }
      markJustLoggedIn();
      toast.info("Redirecting to Google sign-in…");
    },
    onError: (error) => {
      clearAuthReturnPath();
      const message = getFriendlyAuthError(error);
      toast.error(message === getFriendlyAuthError({}) ? "Google login failed. Please try again." : message, { autoClose: 6000 });
      console.error("[Google login failed]", error?.code, error?.message, error);
    },
  });

  // Forgot Password Handler — uses the cooldown-guarded wrapper so a
  // double-tap can't silently kill the first email's link (each new
  // sendPasswordResetEmail invalidates ALL previous oobCodes).
  const [resetSent, setResetSent] = useState(false);
  const [resetEmail, setResetEmail] = useState("");
  const handleForgotPassword = async () => {
    const rawEmail = getValues("email");
    const email = String(rawEmail || "").trim();
    if (!email) {
      toast.error("Please enter your email address first.");
      return;
    }
    if (!sendResetEmail) {
      toast.error("Password reset is unavailable right now (auth service not configured). Please contact support.");
      return;
    }
    try {
      await sendResetEmail(email);
      try {
        localStorage.setItem("chub_reset_email", email);
      } catch {
        /* storage unavailable — non-blocking */
      }
      setResetEmail(email);
      setResetSent(true);
      toast.success("Password reset email sent! Open the NEWEST email and click its link ONCE within 1 hour. Each new request cancels older links.", { autoClose: 8000 });
    } catch (error) {
      // Cooldown message already explains the "each request cancels the last" rule.
      if (error?.code === "auth/too-many-requests" && error?.message?.includes("just sent")) {
        toast.warning(error.message, { autoClose: 7000 });
        return;
      }
      const message = getFriendlyAuthError(error);
      toast.error(error?.message && !error?.code ? error.message : (message === getFriendlyAuthError({}) ? "Failed to send reset email." : message), { autoClose: 6000 });
    }
  };

  if (isUserLoading) return <LoaderDotted />;

  if (user) return <Navigate to={returnPath || "/"} replace />;
  if (authSession) return <Navigate to={{ pathname: "/verify-email", search: authReturnSearch(returnPath) }} replace />;

  return (
    <>
      <HeadTag
        title="Creators Hub Academy | Login"
        description="Log in to your Creators Hub Academy account to access your courses and dashboard."
        path="/login"
        noindex
      />
      <div className="relative min-h-screen overflow-hidden bg-[#030b17] px-4 py-10 text-white">
        <div className="absolute inset-0">
          <div className="absolute -left-20 top-0 h-72 w-72 rounded-full bg-amber-400/20 blur-[110px]" aria-hidden />
          <div className="absolute right-0 top-20 h-80 w-80 rounded-full bg-sky-500/15 blur-[120px]" aria-hidden />
          <div className="absolute bottom-0 left-1/3 h-72 w-72 rounded-full bg-indigo-500/10 blur-[120px]" aria-hidden />
          <div className="absolute inset-0 opacity-20" style={{ backgroundImage: "linear-gradient(rgba(255,255,255,0.08) 1px, transparent 1px), linear-gradient(90deg, rgba(255,255,255,0.08) 1px, transparent 1px)", backgroundSize: "52px 52px" }} aria-hidden />
        </div>

        <div className="relative z-10 mx-auto flex min-h-[calc(100vh-5rem)] max-w-6xl items-center justify-center">
          <div className="grid w-full overflow-hidden rounded-[2rem] border border-white/10 bg-[#091827]/80 shadow-[0_30px_90px_rgba(2,6,23,0.8)] backdrop-blur-xl lg:grid-cols-[1.1fr_0.9fr]">
            <div className="relative hidden overflow-hidden bg-gradient-to-br from-[#071320] via-[#091827] to-[#0b1320] p-10 lg:flex lg:flex-col lg:justify-between">
              <div className="absolute inset-0 bg-[radial-gradient(circle_at_top_left,rgba(250,204,21,0.22),transparent_32%),radial-gradient(circle_at_bottom_right,rgba(59,130,246,0.16),transparent_28%)]" />

              <div className="relative z-10">
                <span className="inline-flex items-center gap-2 rounded-full border border-amber-400/30 bg-amber-400/10 px-3 py-1 text-[10px] font-semibold uppercase tracking-[0.28em] text-amber-200">
                  <span className="h-2 w-2 rounded-full bg-amber-300" />
                  Student Portal
                </span>
                <h1 className="mt-8 max-w-md text-4xl font-black leading-tight tracking-[-0.06em] text-white">
                  Step into your next skill chapter.
                </h1>
              </div>

              <div className="relative z-10 space-y-6">
                <p className="max-w-md text-base leading-relaxed text-slate-300">
                  Learn practical creative and digital skills that grow your career, your income, and your confidence.
                </p>

                <div className="grid gap-4 sm:grid-cols-2">
                  <div className="rounded-2xl border border-white/10 bg-white/5 p-4 backdrop-blur-md">
                    <p className="text-2xl font-black text-amber-300">25+</p>
                    <p className="mt-1 text-xs uppercase tracking-[0.18em] text-slate-400">Courses</p>
                  </div>
                  <div className="rounded-2xl border border-white/10 bg-white/5 p-4 backdrop-blur-md">
                    <p className="text-2xl font-black text-amber-300">3k+</p>
                    <p className="mt-1 text-xs uppercase tracking-[0.18em] text-slate-400">Students</p>
                  </div>
                </div>
              </div>
            </div>

            <motion.div
              initial={{ opacity: 0, y: 30, scale: 0.96 }}
              animate={{ opacity: 1, y: 0, scale: 1 }}
              transition={{ duration: 0.6, ease: "easeOut" }}
              className="bg-[#091827]/80 p-6 sm:p-8 lg:p-10"
            >
              <div className="mb-8 text-center lg:text-left">
                <p className="text-xs font-semibold uppercase tracking-[0.32em] text-amber-300">Welcome back</p>
                <h2 className="mt-3 text-3xl font-black tracking-tight text-white sm:text-4xl">
                  Login to <span className="text-amber-300">Creators Hub</span>
                </h2>
              </div>

              <form onSubmit={handleSubmit(loginMutation.mutate)} className="space-y-5">
                <div>
                  <label className="mb-2 block text-sm font-semibold text-slate-200">
                    Email
                  </label>
                  <div className="flex items-center rounded-xl border border-white/10 bg-[#0d1d2b] px-3 py-3 transition focus-within:border-amber-400/60 focus-within:ring-2 focus-within:ring-amber-400/20">
                    <FaUser className="mr-3 text-amber-300" />
                    <input
                      type="email"
                      {...register("email", { required: "Email is required" })}
                      placeholder="Enter your email"
                      className="w-full bg-transparent text-white placeholder-slate-500 outline-none"
                    />
                  </div>
                  {errors.email && (
                    <p className="mt-1 text-sm text-red-400">{errors.email.message}</p>
                  )}
                </div>

                <div>
                  <label className="mb-2 block text-sm font-semibold text-slate-200">
                    Password
                  </label>
                  <div className="flex items-center rounded-xl border border-white/10 bg-[#0d1d2b] px-3 py-3 transition focus-within:border-amber-400/60 focus-within:ring-2 focus-within:ring-amber-400/20">
                    <FaLock className="mr-3 text-amber-300" />
                    <input
                      type={showPassword ? "text" : "password"}
                      {...register("password", {
                        required: "Password is required",
                      })}
                      placeholder="Enter your password"
                      autoComplete="current-password"
                      className="w-full bg-transparent text-white placeholder-slate-500 outline-none"
                    />
                    <button
                      type="button"
                      onClick={() => setShowPassword((v) => !v)}
                      className="ml-2 text-slate-400 transition hover:text-amber-300"
                      aria-label={showPassword ? "Hide password" : "Show password"}
                      title={showPassword ? "Hide password" : "Show password"}
                    >
                      {showPassword ? <FaEyeSlash /> : <FaEye />}
                    </button>
                  </div>
                  {errors.password && (
                    <p className="mt-1 text-sm text-red-400">{errors.password.message}</p>
                  )}
                </div>

                <div className="flex items-center justify-between text-sm">
                  <label className="inline-flex cursor-pointer items-center gap-2 text-slate-300">
                    <input
                      type="checkbox"
                      {...register("rememberMe")}
                      className="h-4 w-4 rounded accent-amber-400"
                    />
                    Remember me
                  </label>
                  <button
                    type="button"
                    onClick={handleForgotPassword}
                    className="font-medium text-amber-300 transition hover:text-amber-200"
                  >
                    Forgot Password?
                  </button>
                </div>

                {resetSent && (
                  <div className="mt-3 flex items-start gap-2 rounded-xl border border-green-500/30 bg-green-500/10 px-3 py-2 text-sm text-green-200">
                    <FaCheckCircle className="mt-0.5 shrink-0" />
                    <span>
                      Reset email sent to <strong>{resetEmail || "your inbox"}</strong>.
                      Open the <strong>newest</strong> email, click its link <strong>once</strong> within 1 hour.
                      Don't request again: each new email cancels the older links.
                    </span>
                  </div>
                )}

                <button
                  type="submit"
                  className="w-full rounded-xl bg-gradient-to-r from-amber-300 via-yellow-400 to-amber-500 px-4 py-3 font-black text-slate-950 shadow-[0_18px_35px_rgba(250,204,21,0.28)] transition-transform hover:-translate-y-0.5"
                  disabled={loginMutation.isPending}
                >
                  {loginMutation.isPending ? "Logging in..." : "Log In"}
                </button>
              </form>

              <p className="mt-6 text-center text-sm text-slate-400">
                Don't have an account?{" "}
                <Link
                  to={{ pathname: "/signup", search: authReturnSearch(returnPath) }}
                  state={{ from: returnPath || "/" }}
                  className="font-semibold text-amber-300 hover:text-amber-200"
                >
                  Register here
                </Link>
              </p>

              <div className="my-6 flex items-center gap-3 text-xs uppercase tracking-[0.18em] text-slate-500">
                <span className="h-px flex-1 bg-white/10" />
                <span>Or</span>
                <span className="h-px flex-1 bg-white/10" />
              </div>

              <button
                className="flex w-full items-center justify-center rounded-xl border border-white/10 bg-[#0d1d2b] px-4 py-3 font-semibold text-slate-100 transition hover:border-amber-400/50 hover:bg-[#112235]"
                disabled={googleLoginMutation.isPending}
                onClick={() => googleLoginMutation.mutate()}
              >
                <img src={GoogleLogo} alt="Google Logo" className="mr-3 h-5 w-5" />
                {googleLoginMutation.isPending ? "Logging with Google..." : "Login with Google"}
              </button>

              <details className="mt-4 rounded-lg border border-white/10 bg-[#0a1522]/60 px-3 py-2 text-[10px] leading-relaxed text-slate-500">
                <summary className="cursor-pointer select-none font-mono">
                  Build info (click to check you're on the latest version)
                </summary>
                <p className="mt-1 font-mono">
                  commit: 30c01b0 · domain: {window.location.host}<br />
                  project: {import.meta.env.VITE_FIREBASE_PROJECT_ID || "?"} · key:{" "}
                  {String(import.meta.env.VITE_FIREBASE_API_KEY || "").slice(0, 12)}…<br />
                  reset link app: {sendResetEmail ? "yes" : "no"}
                </p>
                <p className="mt-1 text-slate-400">
                  If the <span className="font-mono">key:</span> prefix below is not{" "}
                  <span className="font-mono">AIzaSyCrsEIp</span>, your browser is serving a STALE old build — do
                  <span className="font-mono">Ctrl+Shift+R</span> (hard refresh) and retry.
                </p>
              </details>
            </motion.div>
          </div>
        </div>
      </div>
    </>
  );
}
