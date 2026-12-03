import { useQuery } from "@tanstack/react-query";
import { useState } from "react";
import { toast } from "react-toastify";
import useAuth from "../../hooks/useAuth";
import useAxiosSecure from "../../hooks/useAxiosSecure";

const money = (value) => `₦${Number(value || 0).toLocaleString("en-NG", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;

export default function MyReferrals() {
  const { user } = useAuth();
  const axiosSecure = useAxiosSecure();
  const [copied, setCopied] = useState(false);
  const isTeacher = user?.role === "teacher";
  const approvedTeacher = isTeacher && user?.status === "approved";

  const { data: teacherData, isLoading: teacherLoading, isError: teacherError } = useQuery({
    queryKey: ["teacher-referral-stats", user?.email],
    queryFn: async () => (await axiosSecure.get("/referrals/teacher/me")).data.data,
    enabled: approvedTeacher,
    staleTime: 30000,
  });

  const { data: studentStats } = useQuery({
    queryKey: ["referral-stats", user?.email],
    queryFn: async () => (await axiosSecure.get("/referrals/me/stats")).data.data,
    enabled: !isTeacher,
  });

  const { data: referralsData, isLoading: referralsLoading } = useQuery({
    queryKey: ["my-referrals", user?.email],
    queryFn: async () => (await axiosSecure.get("/referrals/me")).data.data,
    enabled: !isTeacher,
  });

  const teacherCode = teacherData?.referralCode || (approvedTeacher ? user?.referralCode : "");
  const referralLink = isTeacher
    ? approvedTeacher && teacherCode ? `${window.location.origin}/store/${encodeURIComponent(teacherCode)}` : ""
    : user?.referralCode ? `${window.location.origin}/signup?ref=${encodeURIComponent(user.referralCode)}` : "";

  const copyLink = async () => {
    if (!referralLink) {
      toast.info(isTeacher ? "Your storefront link will be available after teacher approval." : "Your referral code is still loading. Refresh and try again.");
      return;
    }
    try {
      await navigator.clipboard.writeText(referralLink);
      setCopied(true);
      toast.success(isTeacher ? "Storefront link copied!" : "Referral link copied!");
      setTimeout(() => setCopied(false), 2000);
    } catch {
      toast.error("Failed to copy link");
    }
  };

  const shareWhatsApp = () => {
    if (!referralLink) return;
    const text = encodeURIComponent(isTeacher
      ? `Explore ${user?.displayName || user?.name || "my"} teacher storefront on Creators Hub Academy: ${referralLink}`
      : `Join Creators Hub Academy using my referral link: ${referralLink}`);
    window.open(`https://wa.me/?text=${text}`, "_blank", "noopener,noreferrer");
  };

  if (isTeacher) {
    const stats = teacherData?.stats || {};
    const recentPurchases = teacherData?.recentPurchases || [];
    return (
      <main className="min-h-screen bg-black p-5 text-white sm:p-6">
        <div className="mx-auto max-w-5xl">
          <p className="text-xs font-bold uppercase tracking-[0.22em] text-amber-400">Teacher tools</p>
          <h1 className="mt-2 text-3xl font-black text-white">Storefront & referrals</h1>
          <p className="mt-2 max-w-3xl text-sm leading-relaxed text-zinc-400">Share your own storefront. Visitors can browse your approved courses, and your referral attribution can still apply if they later purchase a different teacher’s course.</p>

          {!approvedTeacher ? (
            <div className="mt-7 rounded-2xl border border-amber-400/30 bg-amber-400/10 p-5 text-sm text-amber-100">
              Your shareable storefront becomes available once your teacher profile is approved.
            </div>
          ) : teacherError ? (
            <div role="alert" className="mt-7 rounded-2xl border border-red-500/30 bg-red-500/10 p-5 text-sm text-red-200">
              Could not load your storefront stats. Refresh this page and try again.
            </div>
          ) : (
            <>
              <section className="mt-7 grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
                <div className="rounded-xl border border-zinc-800 bg-zinc-950 p-4"><p className="text-2xl font-black">{Number(stats.visits || 0).toLocaleString()}</p><p className="mt-1 text-xs text-zinc-400">Storefront visits</p></div>
                <div className="rounded-xl border border-zinc-800 bg-zinc-950 p-4"><p className="text-2xl font-black text-sky-300">{Number(stats.signups || 0).toLocaleString()}</p><p className="mt-1 text-xs text-zinc-400">Attributed signups</p></div>
                <div className="rounded-xl border border-zinc-800 bg-zinc-950 p-4"><p className="text-2xl font-black text-emerald-300">{Number(stats.purchases || 0).toLocaleString()}</p><p className="mt-1 text-xs text-zinc-400">Verified purchases</p></div>
                <div className="rounded-xl border border-amber-400/25 bg-amber-400/10 p-4"><p className="text-2xl font-black text-amber-300">{money(stats.earned)}</p><p className="mt-1 text-xs text-amber-100">Net referral commission</p></div>
              </section>

              <section className="mt-6 rounded-2xl border border-zinc-800 bg-zinc-950 p-5 sm:p-6">
                <label htmlFor="teacher-storefront-link" className="mb-2 block text-sm font-semibold text-zinc-200">Your shareable storefront URL</label>
                <div className="flex flex-col gap-2 sm:flex-row">
                  <input id="teacher-storefront-link" type="text" readOnly value={referralLink || (teacherLoading ? "Loading your link…" : "Storefront link unavailable")} className="min-w-0 flex-1 rounded-lg border border-zinc-700 bg-zinc-900 px-3 py-2.5 text-sm text-white" />
                  <button type="button" onClick={copyLink} disabled={!referralLink} className="rounded-lg bg-amber-400 px-4 py-2.5 text-sm font-bold text-black transition hover:bg-amber-300 disabled:cursor-not-allowed disabled:opacity-50">{copied ? "Copied!" : "Copy link"}</button>
                  <button type="button" onClick={shareWhatsApp} disabled={!referralLink} className="rounded-lg bg-green-700 px-4 py-2.5 text-sm font-bold text-white transition hover:bg-green-600 disabled:cursor-not-allowed disabled:opacity-50">WhatsApp</button>
                </div>
                {referralLink && <a href={referralLink} target="_blank" rel="noreferrer" className="mt-3 inline-block text-sm font-semibold text-amber-300 underline">Open your storefront</a>}
              </section>

              <section className="mt-6 rounded-2xl border border-amber-400/20 bg-amber-400/5 p-5 sm:p-6">
                <h2 className="text-lg font-bold text-white">How teacher referrals work</h2>
                <ul className="mt-3 list-disc space-y-2 pl-5 text-sm leading-relaxed text-zinc-300">
                  <li>Attribution lasts 30 days from the visitor’s latest eligible teacher-storefront click.</li>
                  <li>You earn 10% of the platform’s existing 10% course fee — equal to 1% of the verified course price.</li>
                  <li>The course owner’s normal 90% sale credit is unchanged. Your separate commission is added to your teacher earnings balance.</li>
                  <li>Commission is recorded only after Paystack verifies a successful paid purchase. Self-referrals do not qualify; processed refunds reverse the matching commission proportionally.</li>
                </ul>
                <p className="mt-3 text-xs text-zinc-500">Payout requests continue through your existing teacher payout page; payouts are manually processed by the Academy.</p>
              </section>

              <section className="mt-6 overflow-hidden rounded-2xl border border-zinc-800 bg-zinc-950">
                <div className="border-b border-zinc-800 p-4"><h2 className="font-bold text-white">Recent attributed purchases</h2></div>
                {teacherLoading ? <p className="p-6 text-sm text-zinc-400">Loading referral activity…</p> : recentPurchases.length === 0 ? <p className="p-6 text-sm text-zinc-400">No verified purchases attributed to your storefront yet.</p> : (
                  <div className="divide-y divide-zinc-800">
                    {recentPurchases.map((item, index) => (
                      <div key={`${item.courseTitle}-${item.createdAt}-${index}`} className="flex flex-col justify-between gap-2 p-4 sm:flex-row sm:items-center">
                        <div><p className="font-semibold text-white">{item.courseTitle}</p><p className="mt-1 text-xs text-zinc-500">{new Date(item.createdAt).toLocaleDateString()}</p></div>
                        <div className="flex flex-wrap items-center gap-3 text-sm">
                          <span className="text-zinc-400">Course {money(item.purchaseAmount)}</span>
                          <span className="font-bold text-emerald-300">Commission {money(item.commissionAmount)}</span>
                          <span className={`rounded-full px-2.5 py-1 text-xs font-semibold ${item.status === "credited" ? "bg-emerald-900/60 text-emerald-300" : item.status === "partially_reversed" ? "bg-amber-900/60 text-amber-200" : item.status === "reversed" ? "bg-red-900/60 text-red-300" : "bg-zinc-800 text-zinc-300"}`}>{String(item.status || "pending").replaceAll("_", " ")}</span>
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </section>
            </>
          )}
        </div>
      </main>
    );
  }

  return (
    <main className="min-h-screen bg-black p-6 text-white">
      <div className="mx-auto max-w-5xl">
        <h1 className="mb-2 text-3xl font-bold text-yellow-400">🎯 Referral Program</h1>
        <p className="mb-6 text-zinc-400">Share your unique signup link. Referral codes are matched by code—not by account email.</p>

        <div className="mb-8 grid grid-cols-1 gap-4 sm:grid-cols-3">
          <div className="rounded-xl border border-zinc-800 bg-zinc-950 p-4 text-center"><p className="text-2xl font-bold">{studentStats?.totalReferrals || 0}</p><p className="text-xs text-zinc-400">Total Referrals</p></div>
          <div className="rounded-xl border border-zinc-800 bg-zinc-950 p-4 text-center"><p className="text-2xl font-bold text-emerald-400">{studentStats?.enrolled || 0}</p><p className="text-xs text-zinc-400">Enrolled</p></div>
          <div className="rounded-xl border border-zinc-800 bg-zinc-950 p-4 text-center"><p className="text-2xl font-bold text-amber-300">{studentStats?.completed || 0}</p><p className="text-xs text-zinc-400">Completed</p></div>
        </div>

        <section className="mb-8 rounded-2xl border border-zinc-800 bg-zinc-950 p-6">
          <label className="mb-2 block text-sm font-semibold text-zinc-300">Your signup referral link</label>
          <div className="flex flex-col gap-2 sm:flex-row">
            <input type="text" readOnly value={referralLink || "Your referral code is loading…"} className="min-w-0 flex-1 rounded-lg border border-zinc-700 bg-zinc-900 px-3 py-2 text-sm text-white" />
            <button type="button" onClick={copyLink} disabled={!referralLink} className="rounded-lg bg-yellow-400 px-4 py-2 text-sm font-semibold text-black disabled:opacity-50">{copied ? "Copied!" : "Copy"}</button>
            <button type="button" onClick={shareWhatsApp} disabled={!referralLink} className="rounded-lg bg-green-700 px-4 py-2 text-sm font-semibold text-white disabled:opacity-50">WhatsApp</button>
          </div>
          <p className="mt-3 text-xs text-zinc-500">A valid signup through your code awards 100 points to you and a 50-point signup bonus to the new learner. Teacher storefront commissions are shown on teacher accounts.</p>
        </section>

        <section className="mb-8 rounded-2xl border border-zinc-800 bg-zinc-950 p-6">
          <h2 className="mb-3 text-lg font-bold text-white">Your referrals</h2>
          {referralsLoading ? <p className="p-4 text-center text-sm text-zinc-400">Loading…</p> : referralsData?.length ? (
            <div className="divide-y divide-zinc-800">
              {referralsData.map((ref) => (
                <div key={ref._id} className="flex flex-col justify-between gap-2 p-4 sm:flex-row sm:items-center">
                  <div><p className="font-medium text-white">{ref.refereeName || ref.refereeEmail}</p><p className="text-xs text-zinc-400">{ref.courseTitle}</p></div>
                  <span className="text-xs text-amber-300">{ref.points || 0} pts · {ref.status}</span>
                </div>
              ))}
            </div>
          ) : <p className="p-4 text-center text-sm text-zinc-400">No course referral records yet. Share your signup link to invite learners.</p>}
        </section>
      </div>
    </main>
  );
}
