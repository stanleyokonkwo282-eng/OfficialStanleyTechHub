import { useEffect, useRef, useState } from "react";
import { Link, Navigate, useLocation, useNavigate } from "react-router";
import { toast } from "react-toastify";
import useAxiosSecure from "../../hooks/useAxiosSecure";
import { useForumAccess } from "../../providers/ForumAccessContext";

function AccessNotice({ title, message, children }) {
  return <main className="min-h-[55vh] bg-black px-4 py-16 text-white"><div className="mx-auto max-w-xl rounded-3xl border border-white/10 bg-zinc-950 p-7 sm:p-9"><p className="text-xs font-bold uppercase tracking-widest text-amber-400">Academy Messenger</p><h1 className="mt-3 text-2xl font-black">{title}</h1><p className="mt-3 text-sm leading-6 text-zinc-400">{message}</p>{children && <div className="mt-5 flex flex-wrap items-center gap-4">{children}</div>}</div></main>;
}

export function RequireForum({ children }) {
  const { access, loading, error, refresh } = useForumAccess();
  if (!access && loading) return <AccessNotice title="Checking chat access" message="Please wait while we check your account." />;
  if (!access && error) return <AccessNotice title="We couldn’t check your access" message={error}><button type="button" onClick={() => refresh({ force: true })} className="rounded-xl bg-amber-400 px-4 py-2 text-sm font-bold text-black">Try again</button><Link to="/dashboard" className="text-sm text-zinc-300 hover:underline">Back to dashboard</Link></AccessNotice>;
  if (!access?.allowed) return <Navigate to="/dashboard/chat-plans" replace />;
  return children;
}

// Paystack returns to the forum URL. Verify BEFORE the access gate redirects,
// so a newly paid but not-yet-unlocked student cannot lose the callback.
function ChatPaymentReturn({ reference }) {
  const axiosSecure = useAxiosSecure();
  const { refresh } = useForumAccess();
  const navigate = useNavigate();
  const [attempt, setAttempt] = useState(0);
  const [error, setError] = useState("");
  const requestRef = useRef(null);

  useEffect(() => {
    if (!reference) return undefined;
    let active = true;
    setError("");
    const key = `${reference}:${attempt}`;
    if (requestRef.current?.key !== key) {
      requestRef.current = { key, promise: axiosSecure.get(`/forum/topup/verify/${encodeURIComponent(reference)}`, { timeout: 20000, skipAuthRedirect: true }) };
    }
    requestRef.current.promise.then(async (response) => {
      if (!active) return;
      if (!response.data?.success) throw new Error(response.data?.message || "Payment could not be verified.");
      const access = await refresh();
      if (!active) return;
      if (!access?.allowed) throw new Error("Your payment was verified, but access could not be refreshed. Please retry before paying again.");
      navigate("/dashboard/chat-forum", { replace: true });
      toast.success(response.data.message || "Your Chat Forum access is ready.");
    }).catch((err) => {
      if (active) setError(err.response?.data?.message || err.response?.data?.error || err.message || "Payment could not be verified. If you were charged, contact support before paying again.");
    });
    return () => { active = false; };
  }, [reference, attempt, axiosSecure, refresh, navigate]);

  if (!reference) return <AccessNotice title="Payment reference missing" message="If you were charged, use the reference on your Paystack receipt or contact support before paying again."><Link to="/dashboard/chat-plans" className="rounded-xl bg-amber-400 px-4 py-2 text-sm font-bold text-black">Verify a purchase</Link><Link to="/contact" className="text-sm text-zinc-300 hover:underline">Contact support</Link></AccessNotice>;
  if (error) return <AccessNotice title="Payment verification needs another try" message={`${error} If you were charged, please do not pay again.`}><button type="button" onClick={() => setAttempt((value) => value + 1)} className="rounded-xl bg-amber-400 px-4 py-2 text-sm font-bold text-black">Retry verification</button><Link to="/contact" className="text-sm text-zinc-300 hover:underline">Contact support</Link></AccessNotice>;
  return <AccessNotice title="Verifying your payment" message="Please keep this page open. We’re checking your payment and unlocking your chat access." />;
}

export function ChatForumRoute({ children }) {
  const location = useLocation();
  const params = new URLSearchParams(location.search);
  if (params.get("topup") === "success") {
    return <ChatPaymentReturn reference={params.get("reference") || params.get("trxref") || ""} />;
  }
  return <RequireForum>{children}</RequireForum>;
}
