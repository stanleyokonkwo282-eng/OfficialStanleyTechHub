import { useRef, useState } from "react";
import { Link, useNavigate } from "react-router";
import { ArrowLeft, ArrowRight, Check, Coins, Headphones, LockKeyhole, MessageCircle, ShieldCheck, Video } from "lucide-react";
import { toast } from "react-toastify";
import HeadTag from "../../components/common/HeadTag";
import useAxiosSecure from "../../hooks/useAxiosSecure";
import { useForumAccess } from "../../providers/ForumAccessContext";
import { CHAT_PACKS } from "../../data/chatPacks";

export default function ChatPlans() {
  const axiosSecure = useAxiosSecure();
  const { access, loading, error: accessError, refresh } = useForumAccess();
  const navigate = useNavigate();
  const [busy, setBusy] = useState("");
  const [message, setMessage] = useState("");
  const [recoveryMessage, setRecoveryMessage] = useState("");
  const [reference, setReference] = useState("");
  const busyRef = useRef(false);

  const startCheckout = async (tier) => {
    if (busyRef.current) return;
    busyRef.current = true; setBusy(tier); setMessage("");
    let redirecting = false;
    try {
      const response = await axiosSecure.post("/forum/topup-initialize", { packageTier: tier }, { skipAuthRedirect: true });
      const url = response.data?.authorization_url || response.data?.authorizationUrl;
      if (url) {
        const destination = new URL(url);
        if (destination.protocol !== "https:") throw new Error("The payment checkout URL is invalid.");
        redirecting = true;
        window.location.assign(destination.href);
      } else if (response.data?.newBalance !== undefined) {
        setMessage(response.data.message || "Your points have been updated.");
        await refresh();
      } else throw new Error(response.data?.message || "Could not start checkout.");
    } catch (err) {
      setMessage(err.response?.data?.error || err.response?.data?.message || err.message || "Could not start checkout. Please try again.");
    } finally {
      if (!redirecting) { busyRef.current = false; setBusy(""); }
    }
  };

  const findRecentPurchases = async () => {
    if (busyRef.current) return;
    busyRef.current = true; setBusy("find"); setRecoveryMessage("");
    try {
      const response = await axiosSecure.post("/forum/topup/recover", {}, { timeout: 30000, skipAuthRedirect: true });
      if (!response.data?.success) throw new Error(response.data?.message || "Could not check recent purchases.");
      setRecoveryMessage(response.data.message || "Recent purchases checked. Please do not pay again.");
      if (response.data.verifiedPurchases) await refresh();
    } catch (err) {
      const detail = err.response?.status === 404
        ? "The recent-purchase check is temporarily unavailable. You can enter your original transaction reference below or contact support; please do not pay again."
        : err.response?.data?.message || err.response?.data?.error || "Could not check recent purchases. Please try later or contact support; do not pay again.";
      setRecoveryMessage(detail);
    } finally { busyRef.current = false; setBusy(""); }
  };

  const restore = async (event) => {
    event.preventDefault();
    const value = reference.trim();
    if (!value || value.length > 200) { setRecoveryMessage("Enter the original Paystack checkout transaction reference."); return; }
    if (busyRef.current) return;
    busyRef.current = true; setBusy("restore"); setRecoveryMessage("");
    try {
      const response = await axiosSecure.get(`/forum/topup/verify/${encodeURIComponent(value)}`, { timeout: 20000, skipAuthRedirect: true });
      if (!response.data?.success) throw new Error(response.data?.message || "Could not verify this payment.");
      const result = await refresh();
      if (result?.allowed) {
        toast.success(response.data.message || "Your payment was verified.");
        navigate("/dashboard/chat-forum", { replace: true });
      } else setRecoveryMessage("Your payment was verified, but access could not be refreshed. Please retry; do not pay again.");
    } catch (err) {
      setRecoveryMessage(err.response?.data?.message || err.response?.data?.error || err.message || "Payment could not be verified. If you were charged, contact support before paying again.");
    } finally { busyRef.current = false; setBusy(""); }
  };

  return (
    <>
      <HeadTag title="Chat Forum plans | Creators Hub Academy" description="Unlock Academy Messenger with a one-time chat points pack." path="/dashboard/chat-plans" noindex />
      <main className="min-h-screen bg-[#08090c] px-4 py-8 text-white sm:px-7 sm:py-12">
        <div className="mx-auto max-w-6xl">
          <Link to="/dashboard" className="inline-flex items-center gap-2 text-sm font-semibold text-zinc-400 transition hover:text-amber-300"><ArrowLeft size={16} /> Back to dashboard</Link>
          <section className="mt-8 overflow-hidden rounded-[28px] border border-amber-300/15 bg-gradient-to-br from-[#1a1710] via-[#101114] to-[#101018] p-6 sm:p-10">
            <div className="grid items-center gap-8 lg:grid-cols-[1.3fr_0.7fr]">
              <div>
                <p className="inline-flex items-center gap-2 rounded-full border border-amber-400/25 bg-amber-400/10 px-3 py-1 text-[11px] font-bold uppercase tracking-[0.2em] text-amber-300"><LockKeyhole size={13} /> Academy Messenger</p>
                <h1 className="mt-5 max-w-2xl text-3xl font-black leading-tight tracking-tight sm:text-5xl">A little connection goes a long way<span className="text-amber-400">.</span></h1>
                <p className="mt-4 max-w-xl text-sm leading-7 text-zinc-300 sm:text-base">Choose any chat points pack to unlock the Chat Forum. It’s a one-time purchase, not a monthly student subscription.</p>
                <div className="mt-6 flex flex-wrap gap-3 text-xs font-semibold text-zinc-200">
                  <span className="inline-flex items-center gap-2 rounded-full border border-white/10 bg-white/5 px-3 py-2"><Check size={14} className="text-amber-400" /> Forum access doesn’t expire</span>
                  <span className="inline-flex items-center gap-2 rounded-full border border-white/10 bg-white/5 px-3 py-2"><Video size={14} className="text-amber-400" /> Voice &amp; video calls are free</span>
                </div>
              </div>
              <div className="rounded-2xl border border-white/10 bg-black/25 p-5 sm:p-6">
                <p className="text-xs font-bold uppercase tracking-[0.18em] text-amber-300">Simple, transparent points</p>
                <div className="mt-5 space-y-4 text-sm text-zinc-300">
                  <div className="flex items-center justify-between gap-4"><span className="flex items-center gap-2"><MessageCircle size={17} className="text-amber-400" /> Text message</span><strong className="text-white">1 point</strong></div>
                  <div className="flex items-center justify-between gap-4"><span className="flex items-center gap-2"><Headphones size={17} className="text-amber-400" /> Voice note</span><strong className="text-white">5 points</strong></div>
                  <div className="flex items-center justify-between gap-4"><span className="flex items-center gap-2"><Video size={17} className="text-amber-400" /> Audio &amp; video calls</span><strong className="text-emerald-400">Free</strong></div>
                </div>
                <p className="mt-5 border-t border-white/10 pt-4 text-xs leading-5 text-zinc-400">Your existing points stay on your account. New students receive 200 starting points; buying a pack adds its points and unlocks the forum.</p>
              </div>
            </div>
          </section>

          {(loading && !access) && <p role="status" className="mt-6 text-sm text-zinc-300">Checking your chat access…</p>}
          {accessError && (!access || access.recoveryPending) && <div role="alert" className="mt-6 rounded-2xl border border-rose-500/30 bg-rose-500/10 p-4 text-sm text-rose-100"><p>{accessError}</p><button type="button" onClick={() => refresh({ force: true })} className="mt-3 font-bold text-amber-300 underline">Retry access check</button></div>}
          {access?.recoveryPending && <div role="alert" className="mt-6 rounded-2xl border border-amber-400/30 bg-amber-400/10 p-4 text-sm leading-6 text-amber-100">We couldn’t finish checking an earlier purchase. <button type="button" onClick={() => refresh({ force: true })} className="font-bold underline">Try the check again</button> or enter your payment reference below before paying again.</div>}
          {access?.allowed && <div className="mt-6 flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-emerald-400/25 bg-emerald-400/10 p-4 text-sm text-emerald-100"><span><strong>Chat Forum is unlocked.</strong> {access.unlimitedChat ? "Your current access includes unlimited chat." : "You can buy more points whenever you need them."}</span><Link to="/dashboard/chat-forum" className="font-bold text-emerald-300 hover:underline">Go to Chat Forum →</Link></div>}
          {message && <div role="alert" className="mt-6 rounded-2xl border border-amber-400/30 bg-amber-400/10 p-4 text-sm leading-6 text-amber-100">{message}</div>}

          <div className="mt-10 flex flex-wrap items-end justify-between gap-3">
            <div><p className="text-xs font-bold uppercase tracking-[0.2em] text-amber-400">Pick your pack</p><h2 className="mt-2 text-2xl font-black tracking-tight sm:text-3xl">One purchase. Lasting access.</h2></div>
            <p className="flex items-center gap-2 text-xs text-zinc-400"><ShieldCheck size={16} className="text-emerald-400" /> Secure checkout with Paystack</p>
          </div>
          <p className="mt-3 text-xs leading-5 text-zinc-400">A payment processing fee may be added at checkout. Review the total before confirming. If an administrator approved you as a teacher, ask them to check your free teacher access before purchasing.</p>
          <div className="mt-5 grid gap-4 md:grid-cols-3">
            {CHAT_PACKS.map((pack) => (
              <article key={pack.id} className={`relative flex flex-col rounded-3xl border p-6 ${pack.id === "pro" ? "border-amber-400/55 bg-[#1e1a12]" : "border-white/10 bg-zinc-900/70"}`}>
                {pack.tag && <span className="absolute right-5 top-5 rounded-full bg-amber-400/15 px-2.5 py-1 text-[10px] font-black tracking-wider text-amber-300">{pack.tag}</span>}
                <div className="flex h-11 w-11 items-center justify-center rounded-2xl bg-amber-400/10 text-amber-300"><Coins size={21} /></div>
                <h3 className="mt-5 pr-16 text-lg font-bold">{pack.name}</h3>
                <p className="mt-1 text-sm text-zinc-400">{pack.points.toLocaleString()} chat points</p>
                <p className="mt-5 text-3xl font-black tracking-tight">{pack.price}<span className="ml-2 text-xs font-medium text-zinc-400">one time</span></p>
                <p className="mt-2 min-h-10 text-xs leading-5 text-zinc-400">{pack.perk}</p>
                <ul className="my-5 space-y-2 border-t border-white/10 pt-5 text-xs text-zinc-300">
                  <li className="flex gap-2"><Check size={15} className="shrink-0 text-amber-400" /> Permanent Chat Forum access</li>
                  <li className="flex gap-2"><Check size={15} className="shrink-0 text-amber-400" /> Points have no expiry</li>
                </ul>
                <button type="button" onClick={() => startCheckout(pack.id)} disabled={!access || loading || !!busy || access.unlimitedChat} className={`mt-auto flex w-full items-center justify-center gap-2 rounded-xl px-4 py-3 text-sm font-black transition disabled:cursor-not-allowed disabled:opacity-50 ${pack.id === "pro" ? "bg-amber-400 text-black hover:bg-amber-300" : "border border-white/15 bg-white/5 text-white hover:bg-white/10"}`}>
                  {busy === pack.id ? "Opening checkout…" : access?.unlimitedChat ? "Included in your access" : `Choose ${pack.name}`} <ArrowRight size={16} />
                </button>
              </article>
            ))}
          </div>

          <section className="mt-8 rounded-3xl border border-white/10 bg-zinc-900/60 p-6 sm:p-7">
            <h2 className="text-lg font-bold">Already bought a chat pack?</h2>
            <p className="mt-2 max-w-2xl text-sm leading-6 text-zinc-400">Sign in to the Academy account used at checkout. You can check its recent purchases without paying again; only a verified payment for this account can be credited. This also works after a free teacher grant.</p>
            <button type="button" onClick={findRecentPurchases} disabled={!!busy || loading} className="mt-4 rounded-xl bg-amber-400 px-5 py-3 text-sm font-black text-black hover:bg-amber-300 disabled:opacity-50">{busy === "find" ? "Checking recent purchases…" : "Find my recent purchases"}</button>
            {recoveryMessage && <p role="status" aria-live="polite" className="mt-4 rounded-xl border border-amber-400/30 bg-amber-400/10 p-4 text-sm leading-6 text-amber-100">{recoveryMessage}</p>}
            <p className="mt-4 text-sm text-zinc-400">Or enter the original Paystack checkout transaction reference below.</p>
            <form onSubmit={restore} className="mt-4 flex flex-col gap-3 sm:flex-row">
              <label className="sr-only" htmlFor="chat-payment-reference">Paystack payment reference</label>
              <input id="chat-payment-reference" value={reference} onChange={(event) => setReference(event.target.value)} maxLength={200} placeholder="Paystack payment reference" autoComplete="off" className="min-w-0 flex-1 rounded-xl border border-white/15 bg-black/50 px-4 py-3 text-sm text-white outline-none placeholder:text-zinc-500 focus:border-amber-400" />
              <button type="submit" disabled={!!busy || loading} className="rounded-xl border border-amber-400/50 px-5 py-3 text-sm font-bold text-amber-300 hover:bg-amber-400/10 disabled:opacity-50">{busy === "restore" ? "Verifying…" : "Verify purchase"}</button>
            </form>
          </section>
          <p className="mt-6 text-center text-xs leading-5 text-zinc-500">Admins and teachers with active teacher access don’t need a separate chat pack. Need help? <Link to="/contact" className="text-amber-400 hover:underline">Contact support</Link>.</p>
        </div>
      </main>
    </>
  );
}
