import { useEffect, useRef, useState } from "react";

const phaseText = (call) => {
  if (call.phase === "preparing") return "Preparing your devices…";
  if (call.phase === "ringing") return "Calling… waiting for the member to answer";
  if (call.phase === "connecting") return "Connecting your call…";
  if (call.phase === "reconnecting") return "Connection interrupted — reconnecting…";
  return "Connected";
};

export default function ForumCallOverlay({ calling, onAccept }) {
  const { call, incoming, micOn, cameraOn, decline, end, toggleMic, toggleCamera } = calling;
  const dialogRef = useRef(null);
  const localRef = useRef(null);
  const remoteRef = useRef(null);
  const [audioBlocked, setAudioBlocked] = useState(false);
  const [minimized, setMinimized] = useState(false);
  const visible = !!(call || incoming);
  const hasCall = !!call;

  useEffect(() => {
    if (!visible || (hasCall && minimized)) return undefined;
    const previous = document.activeElement;
    const dialog = dialogRef.current;
    const first = dialog?.querySelector("button:not([disabled])");
    first?.focus();
    const trap = (event) => {
      if (event.key !== "Tab" || !dialogRef.current) return;
      const buttons = [...dialogRef.current.querySelectorAll("button:not([disabled])")];
      if (!buttons.length) return;
      const head = buttons[0], tail = buttons[buttons.length - 1];
      if (event.shiftKey && document.activeElement === head) { event.preventDefault(); tail.focus(); }
      else if (!event.shiftKey && document.activeElement === tail) { event.preventDefault(); head.focus(); }
    };
    window.addEventListener("keydown", trap);
    return () => {
      window.removeEventListener("keydown", trap);
      if (previous?.isConnected && typeof previous.focus === "function") previous.focus();
    };
  }, [visible, hasCall, minimized]);

  useEffect(() => {
    if (localRef.current) localRef.current.srcObject = call?.localStream || null;
  }, [call?.localStream, call?.callType]);

  useEffect(() => {
    let cancelled = false;
    const media = remoteRef.current;
    if (!media) return undefined;
    media.srcObject = call?.remoteStream || null;
    if (call?.remoteStream && call?.hasRemoteMedia) {
      media.play().then(() => { if (!cancelled) setAudioBlocked(false); }).catch(() => { if (!cancelled) setAudioBlocked(true); });
    }
    return () => { cancelled = true; };
  }, [call?.remoteStream, call?.hasRemoteMedia, call?.callType]);

  if (!visible) return null;
  if (!call && incoming) {
    return (
      <div ref={dialogRef} role="dialog" aria-modal="true" aria-label="Incoming call" className="fixed inset-0 z-[200] bg-black/85 backdrop-blur-md flex items-center justify-center p-4">
        <div className="w-full max-w-sm rounded-3xl border border-amber-500/30 bg-[#10131c] p-6 text-center shadow-2xl shadow-amber-500/10">
          <div className="w-20 h-20 mx-auto rounded-3xl bg-gradient-to-br from-purple-500/40 to-amber-500/20 border border-amber-400/30 flex items-center justify-center text-3xl font-black text-amber-100 overflow-hidden">
            {incoming.peer?.photoURL ? <img src={incoming.peer.photoURL} alt="" className="w-full h-full object-cover" /> : (incoming.peer?.name?.[0]?.toUpperCase() || "A")}
          </div>
          <p className="text-[10px] font-black tracking-[0.2em] uppercase text-amber-400 mt-5">Incoming {incoming.callType === "video" ? "video" : "voice"} call</p>
          <h2 className="text-xl font-black text-white mt-2 break-words">{incoming.peer?.name || "Academy member"}</h2>
          <p className="text-xs text-zinc-400 leading-relaxed mt-2">Free call. Your microphone{incoming.callType === "video" ? " and camera turn" : " turns"} on only if you accept.</p>
          <div className="flex gap-3 mt-6">
            <button type="button" onClick={decline} aria-label="Decline call" className="flex-1 py-3 rounded-xl bg-rose-600/15 border border-rose-500/40 text-rose-200 text-xs font-black hover:bg-rose-600/25">Decline</button>
            <button type="button" onClick={onAccept} aria-label="Accept call" className="flex-1 py-3 rounded-xl bg-emerald-400 text-zinc-950 text-xs font-black hover:bg-emerald-300">Accept</button>
          </div>
          <p className="text-[10px] text-zinc-500 mt-4 leading-relaxed">Calls are peer-to-peer. Your network address may be shared with the other member.</p>
        </div>
      </div>
    );
  }

  return (
    <div ref={dialogRef} role="dialog" aria-modal={!minimized} aria-label="Academy call" data-call-phase={call.phase} data-call-minimized={minimized ? "true" : "false"} className={`fixed z-[200] bg-[#070a11] flex flex-col overflow-hidden ${minimized ? "bottom-3 right-3 w-[calc(100vw-1.5rem)] max-w-sm h-80 rounded-2xl border border-white/20 shadow-2xl" : "inset-0"}`}>
      <div className="shrink-0 flex justify-between items-center gap-3 px-4 py-3 border-b border-white/10 bg-[#10131c]">
        <div className="min-w-0">
          <p className="text-[10px] font-black uppercase tracking-[0.18em] text-amber-400">Academy {call.callType === "video" ? "video" : "voice"} · free</p>
          <h2 className="text-sm font-bold text-white truncate">{call.peer?.name || "Academy member"}</h2>
        </div>
        <div className="flex items-center gap-2 shrink-0">
          <span role="status" className={`max-w-32 text-right text-[10px] font-bold ${call.phase === "connected" ? "text-emerald-400" : "text-zinc-400"}`}>{phaseText(call)}</span>
          <button type="button" onClick={() => setMinimized((value) => !value)} className="rounded-lg border border-white/20 px-2 py-1.5 text-[10px] font-bold text-white hover:bg-white/10" aria-label={minimized ? "Expand call" : "Minimize call to browse"}>{minimized ? "Expand" : "Minimize"}</button>
        </div>
      </div>
      <div className="flex-1 min-h-0 relative bg-[radial-gradient(circle_at_center,rgba(168,85,247,0.12),transparent_60%)] flex items-center justify-center overflow-hidden">
        {call.callType === "video" ? (
          <>
            <video ref={remoteRef} data-testid="remote-call-media" autoPlay playsInline className={`w-full h-full object-contain ${call.hasRemoteMedia ? "block" : "hidden"}`} />
            {!call.hasRemoteMedia && <div className="text-center p-5"><div className="w-20 h-20 mx-auto rounded-3xl border border-amber-500/25 bg-amber-500/10 text-amber-300 text-3xl font-black flex items-center justify-center">{call.peer?.name?.[0]?.toUpperCase() || "A"}</div><p className="text-xs text-zinc-400 mt-4">{phaseText(call)}</p></div>}
            {call.localStream && <div className="absolute top-3 right-3 w-24 h-32 sm:w-36 sm:h-44 bg-black rounded-2xl border border-white/20 shadow-xl overflow-hidden"><video ref={localRef} data-testid="local-call-media" autoPlay playsInline muted className={`w-full h-full object-cover scale-x-[-1] ${cameraOn ? "" : "opacity-0"}`} /><span className="absolute bottom-1 left-2 text-[9px] font-black text-white bg-black/60 px-1.5 py-0.5 rounded">YOU{cameraOn ? "" : " · CAMERA OFF"}</span></div>}
          </>
        ) : (
          <div className="text-center p-5"><div className="w-24 h-24 mx-auto rounded-3xl border border-amber-500/30 bg-gradient-to-br from-amber-500/20 to-purple-500/20 text-amber-200 text-4xl font-black flex items-center justify-center">{call.peer?.name?.[0]?.toUpperCase() || "A"}</div><p className="text-sm font-bold text-white mt-4">{call.peer?.name || "Academy member"}</p><p className="text-xs text-zinc-500 mt-1">{phaseText(call)}</p><audio ref={remoteRef} data-testid="remote-call-media" autoPlay playsInline /></div>
        )}
        {audioBlocked && <button type="button" onClick={() => remoteRef.current?.play().then(() => setAudioBlocked(false)).catch(() => {})} className="absolute bottom-4 left-1/2 -translate-x-1/2 px-4 py-2 rounded-xl bg-white text-zinc-950 text-xs font-black shadow-xl">Tap to enable call audio</button>}
      </div>
      <div className="shrink-0 border-t border-white/10 bg-[#10131c] px-3 sm:px-5 py-3">
        <div className="flex flex-wrap justify-center gap-2">
          <button type="button" onClick={toggleMic} disabled={!call.localStream} aria-label={micOn ? "Mute microphone" : "Unmute microphone"} className="px-4 py-2.5 rounded-xl bg-white/5 border border-white/10 text-white text-xs font-bold hover:bg-white/10 disabled:opacity-40">{micOn ? "Mute mic" : "Unmute mic"}</button>
          {call.callType === "video" && <button type="button" onClick={toggleCamera} disabled={!call.localStream} aria-label={cameraOn ? "Turn camera off" : "Turn camera on"} className="px-4 py-2.5 rounded-xl bg-white/5 border border-white/10 text-white text-xs font-bold hover:bg-white/10 disabled:opacity-40">{cameraOn ? "Camera off" : "Camera on"}</button>}
          <button type="button" onClick={end} aria-label="End call" className="px-5 py-2.5 rounded-xl bg-rose-600 text-white text-xs font-black hover:bg-rose-500">End call</button>
        </div>
        <p className="text-center text-[9px] text-zinc-500 mt-2 leading-relaxed">Free · Keep Academy open; minimize to browse · Peer-to-peer may share network addresses{call.relayConfigured === false ? " · Some networks may require a relay" : ""}</p>
      </div>
    </div>
  );
}
