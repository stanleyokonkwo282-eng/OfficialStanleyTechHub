import { useContext } from "react";
import { Link } from "react-router";
import HeadTag from "../../components/common/HeadTag";
import { NotificationContext } from "../../providers/NotificationContext";
import { callNotificationTitle, callDurationText } from "../../utils/callNotificationText";

export default function CallNotifications() {
  const { callNotifications, callUnread, isLoading, refreshNotifications, markAsRead, markAllAsRead, pushEnabled, pushBusy, pushError, enablePush, disablePush } = useContext(NotificationContext);
  return (
    <>
      <HeadTag title="Creators Hub Academy | Call notifications" description="Your private Academy call history." path="/dashboard/call-notifications" noindex />
      <main className="min-h-screen bg-black text-white p-4 sm:p-8">
        <div className="mx-auto max-w-3xl">
          <div className="flex flex-wrap items-start justify-between gap-3">
            <div><p className="text-xs font-bold uppercase tracking-widest text-amber-400">Academy Messenger</p><h1 className="mt-1 text-2xl sm:text-3xl font-black">Call notifications {callUnread > 0 && <span className="rounded-full bg-rose-600 px-2 py-1 text-xs align-middle">{callUnread} new</span>}</h1></div>
            <div className="flex gap-2"><button type="button" onClick={refreshNotifications} disabled={isLoading} className="rounded-xl border border-white/20 px-3 py-2 text-xs font-bold hover:bg-white/10">Refresh</button>{callUnread > 0 && <button type="button" onClick={() => markAllAsRead("call")} className="rounded-xl bg-amber-400 px-3 py-2 text-xs font-bold text-black hover:bg-amber-300">Mark all read</button>}</div>
          </div>
          <p className="mt-3 text-sm leading-relaxed text-zinc-400">Your call history is private. Connected time starts when both browsers report a connection and can include brief reconnects; an interrupted call may show an estimated duration.</p>
          <div className="mt-5 rounded-2xl border border-amber-500/20 bg-zinc-900 p-4">
            <div className="flex flex-wrap items-center justify-between gap-3"><div><h2 className="text-sm font-bold">Call alerts on this device</h2><p className="mt-1 text-xs text-zinc-400">{pushEnabled ? "Enabled for this signed-in session." : "Enable to receive browser notifications when Academy is closed."}</p></div><button type="button" onClick={pushEnabled ? disablePush : enablePush} disabled={pushBusy} className="rounded-xl border border-amber-500/50 px-3 py-2 text-xs font-bold text-amber-200 hover:bg-amber-500/10 disabled:opacity-50">{pushBusy ? "Updating…" : pushEnabled ? "Turn off alerts" : "Enable alerts"}</button></div>
            <p className="mt-3 text-xs leading-relaxed text-zinc-500">Permission and browser/OS background support are required. Closed-site alerts use your device’s notification sound; custom ringtones play while Academy is open. On iPhone/iPad, add Academy to your Home Screen and open it there. Open an alert to answer; it may arrive after the call ends.</p>
            {pushError && <p role="alert" className="mt-2 text-xs text-rose-300">{pushError}</p>}
          </div>
          <div className="mt-5 overflow-hidden rounded-2xl border border-white/10 bg-zinc-950">
            {callNotifications.length === 0 ? <p className="p-6 text-sm text-zinc-400">No call notifications yet.</p> : callNotifications.map((item) => (
              <article key={item._id} className={`flex gap-3 border-b border-white/5 p-4 last:border-0 ${item.read ? "" : "bg-amber-400/5"}`}>
                <span aria-hidden className={`mt-1 h-2 w-2 shrink-0 rounded-full ${item.read ? "bg-zinc-700" : "bg-amber-400"}`} />
                <div className="min-w-0 flex-1"><h2 className="text-sm font-bold break-words">{callNotificationTitle(item)}</h2>{callDurationText(item) && <p className="mt-1 text-xs font-bold text-amber-300">{callDurationText(item)}</p>}<p className="mt-1 text-xs text-zinc-500">{new Date(item.endedAt || item.createdAt).toLocaleString()}</p></div>
                {!item.read && <button type="button" onClick={() => markAsRead(item._id, "call")} className="shrink-0 self-start rounded-lg border border-white/15 px-2 py-1.5 text-xs text-zinc-300 hover:bg-white/10">Mark read</button>}
              </article>
            ))}
          </div>
          <Link to="/dashboard/chat-forum" className="mt-5 inline-block text-sm font-bold text-amber-400 hover:text-amber-300">Go to Messenger →</Link>
        </div>
      </main>
    </>
  );
}
