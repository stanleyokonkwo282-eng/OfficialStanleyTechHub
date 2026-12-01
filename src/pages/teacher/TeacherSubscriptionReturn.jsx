import { useEffect, useRef, useState } from "react";
import { Link, useNavigate, useParams } from "react-router";
import { toast } from "react-toastify";
import useAuth from "../../hooks/useAuth";
import useAxiosSecure from "../../hooks/useAxiosSecure";
import { useForumAccess } from "../../providers/ForumAccessContext";

export default function TeacherSubscriptionReturn() {
  const { reference } = useParams();
  const { reloadAuthUser } = useAuth();
  const { refresh } = useForumAccess();
  const axiosSecure = useAxiosSecure();
  const navigate = useNavigate();
  const [attempt, setAttempt] = useState(0);
  const [error, setError] = useState("");
  const requestRef = useRef(null);

  useEffect(() => {
    let active = true;
    setError("");
    const key = `${reference}:${attempt}`;
    if (requestRef.current?.key !== key) {
      requestRef.current = { key, promise: axiosSecure.get(`/subscriptions/verify/${encodeURIComponent(reference || "")}`, { timeout: 20000, skipAuthRedirect: true }) };
    }
    requestRef.current.promise.then(async (response) => {
      if (!active) return;
      if (!response.data?.success) throw new Error(response.data?.message || "Could not verify subscription.");
      const user = await reloadAuthUser();
      if (!active) return;
      if (!user?.role) throw new Error("Your payment was verified, but your account could not be refreshed. Please retry.");
      await refresh();
      if (!active) return;
      if (response.data.approvalRequired) {
        navigate("/become-teacher", { replace: true });
        toast.warning(response.data.message || "Your subscription is recorded, but teacher access needs administrator review. Please do not pay again.");
      } else {
        navigate(user.role === "teacher" ? "/dashboard/teacher/subscription" : "/dashboard", { replace: true });
        toast.success(response.data.message || "Teacher subscription activated.");
      }
    }).catch((err) => {
      if (active) setError(err.response?.data?.message || err.message || "Could not verify subscription. If you were charged, retry before paying again.");
    });
    return () => { active = false; };
  }, [reference, attempt, axiosSecure, reloadAuthUser, refresh, navigate]);

  return <main className="min-h-[55vh] bg-black px-4 py-16 text-white"><div className="mx-auto max-w-xl rounded-3xl border border-white/10 bg-zinc-950 p-7"><p className="text-xs font-bold uppercase tracking-widest text-amber-400">Teacher subscription</p><h1 className="mt-3 text-2xl font-black">{error ? "Verification needs another try" : "Verifying your payment"}</h1><p role={error ? "alert" : "status"} className="mt-3 text-sm leading-6 text-zinc-400">{error ? `${error} If you were charged, please don’t pay again.` : "Please keep this page open while we verify your subscription."}</p>{error && <div className="mt-5 flex gap-4"><button type="button" onClick={() => setAttempt((n) => n + 1)} className="rounded-xl bg-amber-400 px-4 py-2 text-sm font-bold text-black">Retry</button><Link to="/contact" className="self-center text-sm text-zinc-300 hover:underline">Contact support</Link></div>}</div></main>;
}
