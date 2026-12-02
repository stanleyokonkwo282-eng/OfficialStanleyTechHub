import { useState } from "react";
import { Link, Navigate, useLocation, useNavigate } from "react-router";
import { toast } from "react-toastify";
import HeadTag from "../components/common/HeadTag";
import LoaderSpinner from "../components/common/LoaderSpinner";
import useAuth from "../hooks/useAuth";
import { authReturnFromSearch, authReturnSearch, clearAuthReturnPath, readAuthReturnPath, rememberAuthReturnPath, safeAuthReturnPath } from "../utils/authReturn";
import { academyEmailHref } from "../utils/academyContactLinks";

const friendlyEmailError = (error) => {
  if (error?.code === "auth/too-many-requests") return "A verification email was recently requested or the limit was reached. Wait a few minutes, then try again.";
  if (error?.code === "auth/network-request-failed") return "Could not connect. Check your connection and try again.";
  return "Could not send a verification email. Please try again or contact support.";
};

export default function VerifyEmail() {
  const { user, firebaseUser, isUserLoading, accountError, accountMissing, reloadAuthUser, sendVerificationEmail, userLogout } = useAuth();
  const location = useLocation();
  const navigate = useNavigate();
  const [busy, setBusy] = useState("");
  const [confirmNewProfile, setConfirmNewProfile] = useState(false);
  const [notice, setNotice] = useState(location.state?.verificationSent
    ? "Verification email sent. Check your inbox and spam folder." : "");
  const returnPath = authReturnFromSearch(location.search) || safeAuthReturnPath(location.state?.from) || readAuthReturnPath();

  const onSend = async () => {
    if (busy) return;
    setBusy("send"); setNotice("");
    try {
      const result = await sendVerificationEmail();
      setNotice(result?.alreadyVerified ? "Your email already appears verified. Select the button below to continue." : "Verification email sent. Check your inbox and spam folder.");
    } catch (error) { setNotice(friendlyEmailError(error)); }
    finally { setBusy(""); }
  };
  const onContinue = async (createIfMissing = false) => {
    if (busy) return;
    setBusy("check"); setNotice("");
    const account = await reloadAuthUser({ createIfMissing });
    if (account) {
      clearAuthReturnPath();
      toast.success("Your account is ready.");
      navigate(returnPath || "/dashboard", { replace: true });
    } else setNotice("We could not confirm verification or finish account setup yet. Open the email link, then try again. If the problem continues, contact support.");
    setBusy("");
  };
  const onSwitch = async () => {
    if (busy) return;
    setBusy("switch");
    rememberAuthReturnPath(returnPath);
    try {
      // Logout performs a hard reload to clear account caches; supply the
      // return path explicitly so it survives even without sessionStorage.
      await userLogout({ returnTo: returnPath });
      setBusy("");
    } catch { setNotice("Could not sign out. Please try again."); setBusy(""); }
  };

  if (isUserLoading) return <LoaderSpinner />;
  if (!firebaseUser && !user) return <Navigate to={{ pathname: "/login", search: authReturnSearch(returnPath) }} replace />;
  if (user && firebaseUser?.emailVerified === true && !busy) return <Navigate to={returnPath || "/dashboard"} replace />;

  const verified = firebaseUser?.emailVerified === true;
  return (
    <main className="min-h-[70vh] bg-slate-50 px-4 py-12 dark:bg-gray-950">
      <HeadTag title="Verify your email | Creators Hub Academy" description="Verify your email to access your Academy account." path="/verify-email" noindex />
      <section className="mx-auto max-w-xl rounded-2xl border border-slate-200 bg-white p-6 shadow-sm dark:border-gray-700 dark:bg-gray-900 sm:p-8">
        <p className="text-sm font-semibold uppercase tracking-wide text-blue-600">Account security</p>
        <h1 className="mt-2 text-2xl font-bold text-slate-900 dark:text-white">{verified ? "Finish account setup" : "Verify your email"}</h1>
        <p className="mt-4 text-slate-700 dark:text-gray-300">
          {verified ? "Your email is verified. Continue to load or finish setting up your Academy account." : "Before accessing your Academy account, verify the email address you used to sign in."}
        </p>
        {firebaseUser?.email && <p className="mt-3 break-all font-semibold text-slate-900 dark:text-white">{firebaseUser.email}</p>}
        {!verified && <p className="mt-3 text-sm text-slate-600 dark:text-gray-400">Open the verification link in the email, then return here and select “I have verified my email”. Check spam or request another email if it does not arrive. If you just signed up, keep this tab open so your referral and profile details can be used when setup finishes.</p>}
        {notice && <p role="status" className="mt-4 rounded-lg bg-blue-50 p-3 text-sm text-blue-900 dark:bg-blue-950 dark:text-blue-100">{notice}</p>}
        {accountError && <p role="alert" className="mt-4 text-sm text-amber-700 dark:text-amber-300">{accountError}</p>}
        <div className="mt-6 flex flex-col gap-3 sm:flex-row sm:flex-wrap">
          <button type="button" disabled={!!busy} onClick={() => onContinue(false)} className="rounded-lg bg-blue-600 px-5 py-3 font-semibold text-white hover:bg-blue-700 disabled:opacity-60">{busy === "check" ? "Checking…" : verified ? "Continue to your account" : "I have verified my email"}</button>
          {!verified && <button type="button" disabled={!!busy} onClick={onSend} className="rounded-lg border border-blue-600 px-5 py-3 font-semibold text-blue-700 hover:bg-blue-50 disabled:opacity-60 dark:text-blue-300">{busy === "send" ? "Sending…" : "Send verification email"}</button>}
          <button type="button" disabled={!!busy} onClick={onSwitch} className="rounded-lg border border-slate-300 px-5 py-3 font-semibold text-slate-700 hover:bg-slate-50 disabled:opacity-60 dark:border-gray-600 dark:text-gray-200">Use another account</button>
        </div>
        {verified && accountMissing && <div className="mt-6 rounded-lg border border-amber-300 bg-amber-50 p-4 text-sm text-amber-950 dark:border-amber-700 dark:bg-amber-950 dark:text-amber-100">
          {!confirmNewProfile ? <button type="button" disabled={!!busy} onClick={() => setConfirmNewProfile(true)} className="font-semibold underline disabled:opacity-60">I am new; set up my Academy profile</button> : <>
            <p>Only continue if you are new to Academy. If you already have purchases, points, courses or certificates, contact support instead so those records can be recovered; a new profile will not restore them.</p>
            <div className="mt-3 flex flex-wrap gap-3">
              <button type="button" disabled={!!busy} onClick={() => onContinue(true)} className="rounded-lg bg-amber-600 px-4 py-2 font-semibold text-white disabled:opacity-60">Confirm new profile</button>
              <button type="button" disabled={!!busy} onClick={() => setConfirmNewProfile(false)} className="font-semibold underline disabled:opacity-60">Go back</button>
            </div>
          </>}
        </div>}
        <div className="mt-8 border-t border-slate-200 pt-5 text-sm text-slate-600 dark:border-gray-700 dark:text-gray-400">
          <p><strong>Can’t access this mailbox?</strong> Contact Academy support for identity and account recovery. Do not create a replacement account or pay again while recovering purchases, balances or learning history. Never send support your password or verification link.</p>
          <p className="mt-3"><a href={academyEmailHref("account recovery")} className="font-semibold text-blue-600 underline">Email support</a> · <Link to="/contact" className="font-semibold text-blue-600 underline">Other contact details</Link> · <Link to={{ pathname: "/login", search: authReturnSearch(returnPath) }} className="font-semibold text-blue-600 underline">Sign in</Link></p>
        </div>
      </section>
    </main>
  );
}
