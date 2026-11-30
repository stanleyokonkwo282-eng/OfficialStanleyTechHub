import { useCallback, useEffect, useRef, useState } from "react";

const makeId = () => {
  if (globalThis.crypto?.randomUUID) return globalThis.crypto.randomUUID();
  const bytes = new Uint8Array(16);
  globalThis.crypto.getRandomValues(bytes);
  bytes[6] = (bytes[6] & 15) | 64;
  bytes[8] = (bytes[8] & 63) | 128;
  const hex = Array.from(bytes, (value) => value.toString(16).padStart(2, "0")).join("");
  return `${hex.slice(0, 8)}-${hex.slice(8, 12)}-${hex.slice(12, 16)}-${hex.slice(16, 20)}-${hex.slice(20)}`;
};

const stopStream = (stream) => {
  if (stream) stream.getTracks().forEach((track) => track.stop());
};

const getError = (err, fallback) => err?.response?.data?.error || err?.response?.data?.message || fallback;

const connectionStatus = (pc) => {
  const peer = pc?.connectionState;
  const ice = pc?.iceConnectionState;
  // ICE can still report connected while DTLS or the overall connection has
  // failed. Never label that failure as a healthy call.
  if (peer === "failed" || ice === "failed") return "failed";
  if (peer === "disconnected" || ice === "disconnected") return "disconnected";
  if (peer === "connected") return "connected";
  // Older browsers without the aggregate state can use ICE as a fallback.
  if (typeof peer !== "string" && ["connected", "completed"].includes(ice)) return "connected";
  return "connecting";
};

// Encrypted media is exchanged between the two browsers, directly or through
// a relay. The authenticated API carries only short-lived signaling. Calls
// cost zero points.
export default function useForumCalling(axiosSecure, onError, onNotice, enabled = true, identity = "") {
  const [call, setCall] = useState(null);
  const [incoming, setIncoming] = useState(null);
  const [micOn, setMicOn] = useState(true);
  const [cameraOn, setCameraOn] = useState(true);
  const mountedRef = useRef(false);
  const sessionRef = useRef(null);
  const incomingRef = useRef(null);
  const busyRef = useRef(false);

  const updateCall = useCallback((session, changes) => {
    if (!mountedRef.current || session.closed || sessionRef.current !== session) return;
    setCall((previous) => previous?.id === session.id ? { ...previous, ...changes } : previous);
  }, []);

  const finish = useCallback((session, { notify = true, error = "", notice = "" } = {}) => {
    if (!session || session.closed) return;
    session.closed = true;
    if (session.timer) clearInterval(session.timer);
    if (session.disconnectTimer) clearTimeout(session.disconnectTimer);
    if (session.pc) {
      session.pc.onicecandidate = null;
      session.pc.ontrack = null;
      session.pc.onconnectionstatechange = null;
      session.pc.oniceconnectionstatechange = null;
      try { session.pc.close(); } catch { /* already closed */ }
    }
    stopStream(session.localStream);
    stopStream(session.remoteStream);
    if (sessionRef.current === session) sessionRef.current = null;
    busyRef.current = false;
    if (notify && session.invitationRequested) {
      // A second tab may already have accepted the same invitation. Until this
      // tab's own answer succeeds, only decline a still-ringing call; never end
      // a call accepted elsewhere. If our in-flight answer later succeeds, the
      // closed-session branch in accept() ends it explicitly.
      const action = session.direction === "incoming" && !session.acceptedConfirmed ? "decline" : "end";
      axiosSecure.post(`/forum/calls/${encodeURIComponent(session.id)}/${action}`, {}, { skipAuthRedirect: true }).catch(() => {});
    }
    if (mountedRef.current) {
      setCall(null);
      setMicOn(true);
      setCameraOn(true);
      if (error) onError(error);
      else if (notice) onNotice(notice);
    }
  }, [axiosSecure, onError, onNotice]);

  useEffect(() => {
    // The calling engine stays mounted so changes in access do not remount
    // unrelated pages (including a payment return), but its session is always
    // closed and cleared when the identity or entitlement changes.
    mountedRef.current = true;
    incomingRef.current = null;
    setIncoming(null);
    setCall(null);
    setMicOn(true);
    setCameraOn(true);
    return () => {
      mountedRef.current = false;
      const invitation = incomingRef.current;
      incomingRef.current = null;
      if (invitation?.id) axiosSecure.post(`/forum/calls/${encodeURIComponent(invitation.id)}/decline`, {}, { skipAuthRedirect: true }).catch(() => {});
      if (sessionRef.current) finish(sessionRef.current);
    };
  }, [axiosSecure, finish, enabled, identity]);

  // The calling provider lives above routes: any signed-in page can receive an
  // invitation. Opening it never turns on a microphone or camera.
  useEffect(() => {
    if (!enabled) return undefined;
    let cancelled = false;
    let loading = false;
    const pollIncoming = async () => {
      if (loading || busyRef.current || sessionRef.current) return;
      loading = true;
      try {
        const response = await axiosSecure.get("/forum/calls/incoming");
        if (cancelled || busyRef.current || sessionRef.current) return;
        const next = response.data?.call?.status === "ringing" ? response.data.call : null;
        incomingRef.current = next;
        setIncoming((previous) => previous?.id === next?.id ? previous : next);
      } catch { /* Existing messaging remains available if call signaling is offline. */ }
      finally { loading = false; }
    };
    const onVisible = () => { if (document.visibilityState === "visible") pollIncoming(); };
    const onPush = (event) => { if (event.data?.kind === "academy-call-push") pollIncoming(); };
    pollIncoming();
    const interval = setInterval(pollIncoming, 5000);
    document.addEventListener("visibilitychange", onVisible);
    navigator.serviceWorker?.addEventListener("message", onPush);
    return () => {
      cancelled = true; clearInterval(interval);
      document.removeEventListener("visibilitychange", onVisible);
      navigator.serviceWorker?.removeEventListener("message", onPush);
    };
  }, [axiosSecure, enabled, identity]);

  // A network outage must not leave an expired invitation ringing forever.
  useEffect(() => {
    if (!incoming?.id || !incoming.ringExpiresAt) return undefined;
    const delay = Math.max(0, new Date(incoming.ringExpiresAt).getTime() - Date.now());
    if (!Number.isFinite(delay)) return undefined;
    const id = incoming.id;
    const timer = setTimeout(() => {
      if (incomingRef.current?.id === id) incomingRef.current = null;
      setIncoming((previous) => previous?.id === id ? null : previous);
    }, delay);
    return () => clearTimeout(timer);
  }, [incoming?.id, incoming?.ringExpiresAt]);

  const flushCandidates = useCallback(async (session) => {
    if (!session.serverReady || session.closed || session.flushing || !session.candidates.length) return;
    session.flushing = true;
    const batch = session.candidates.slice(0, 20);
    let sent = false;
    try {
      await axiosSecure.post(`/forum/calls/${encodeURIComponent(session.id)}/candidates`, { candidates: batch });
      session.candidates.splice(0, batch.length);
      sent = true;
    } catch { /* The next poll retries; candidate ids make retries idempotent. */ }
    finally {
      session.flushing = false;
      if (sent && !session.closed && session.candidates.length) queueMicrotask(() => flushCandidates(session));
    }
  }, [axiosSecure]);

  const applyCandidates = useCallback(async (session, candidates) => {
    if (!session.pc?.remoteDescription || !Array.isArray(candidates)) return;
    for (const candidate of candidates) {
      if (session.closed || !candidate?.id || session.seen.has(candidate.id)) continue;
      session.seen.add(candidate.id);
      try {
        await session.pc.addIceCandidate({
          candidate: candidate.candidate,
          sdpMid: candidate.sdpMid ?? null,
          sdpMLineIndex: candidate.sdpMLineIndex ?? null,
          ...(candidate.usernameFragment ? { usernameFragment: candidate.usernameFragment } : {}),
        });
      } catch { /* A stale or unusable candidate must not block later ones. */ }
    }
  }, []);

  // Record a connected duration only once each browser actually reports a
  // WebRTC connection. Retry on subsequent polls if the acknowledgement fails.
  const reportConnected = useCallback(async (session) => {
    if (session.closed || !session.serverReady || !session.connected || session.connectedReported || session.reportingConnection) return;
    session.reportingConnection = true;
    try {
      await axiosSecure.post(`/forum/calls/${encodeURIComponent(session.id)}/connected`, {});
      session.connectedReported = true;
    } catch { /* retry while the session is active */ }
    finally { session.reportingConnection = false; }
  }, [axiosSecure]);

  const pollCall = useCallback(async (session) => {
    if (session.closed || !session.serverReady || session.polling) return;
    session.polling = true;
    try {
      const response = await axiosSecure.get(`/forum/calls/${encodeURIComponent(session.id)}`);
      if (session.closed) return;
      const remote = response.data?.call;
      if (!remote) throw new Error("Missing call status");
      session.failures = 0;
      if (session.connected && connectionStatus(session.pc) === "connected") {
        updateCall(session, { phase: "connected" });
        reportConnected(session);
      }
      if (["declined", "ended", "expired"].includes(remote.status)) {
        const notice = remote.status === "declined" ? "The member declined your call." : remote.status === "expired" ? "The call invitation expired." : "The call ended.";
        finish(session, { notify: false, notice });
        return;
      }
      if (session.direction === "outgoing" && remote.status === "accepted" && remote.answer && !session.pc.remoteDescription) {
        await session.pc.setRemoteDescription({ type: "answer", sdp: remote.answer });
        updateCall(session, { phase: session.connected ? "connected" : "connecting" });
      }
      await applyCandidates(session, remote.candidates);
      flushCandidates(session);
    } catch (err) {
      if (session.closed) return;
      if (err?.response?.status === 404) {
        finish(session, { notify: false, error: "This call is no longer available." });
      } else {
        session.failures += 1;
        if (session.failures >= 5) finish(session, { error: "Lost contact with the call service. Please try again." });
        else if (session.connected) updateCall(session, { phase: "reconnecting" });
      }
    } finally { session.polling = false; }
  }, [applyCandidates, axiosSecure, finish, flushCandidates, reportConnected, updateCall]);

  const preparePeer = useCallback((session, iceServers) => {
    const pc = new RTCPeerConnection({ iceServers });
    session.pc = pc;
    session.remoteStream = new MediaStream();
    session.localStream.getTracks().forEach((track) => pc.addTrack(track, session.localStream));
    pc.onicecandidate = (event) => {
      if (session.closed || !event.candidate) return;
      const candidate = event.candidate.toJSON();
      session.candidates.push({
        id: makeId(), candidate: candidate.candidate, sdpMid: candidate.sdpMid ?? null,
        sdpMLineIndex: candidate.sdpMLineIndex ?? null, usernameFragment: candidate.usernameFragment ?? null,
      });
      flushCandidates(session);
    };
    pc.ontrack = (event) => {
      if (session.closed) return;
      const tracks = event.streams?.[0]?.getTracks() || [event.track];
      for (const track of tracks) {
        if (!session.remoteStream.getTracks().some((existing) => existing.id === track.id)) session.remoteStream.addTrack(track);
      }
      updateCall(session, { remoteStream: session.remoteStream, hasRemoteMedia: true });
    };
    const connectionChanged = () => {
      if (session.closed) return;
      const status = connectionStatus(pc);
      if (status === "failed") {
        finish(session, { error: "The call could not connect. Check both networks; some networks require a relay." });
      } else if (status === "disconnected" && session.connected) {
        updateCall(session, { phase: "reconnecting" });
        if (!session.disconnectTimer) session.disconnectTimer = setTimeout(() => {
          if (!session.closed) finish(session, { error: "The call disconnected. Please try again." });
        }, 20000);
      } else if (status === "connected") {
        session.connected = true;
        if (session.disconnectTimer) clearTimeout(session.disconnectTimer);
        session.disconnectTimer = null;
        updateCall(session, { phase: "connected" });
        reportConnected(session);
      }
    };
    pc.onconnectionstatechange = connectionChanged;
    pc.oniceconnectionstatechange = connectionChanged;
    return pc;
  }, [finish, flushCandidates, reportConnected, updateCall]);

  const createSession = useCallback((id, peer, callType, direction) => ({
    id, peer, callType, direction, pc: null, localStream: null, remoteStream: null,
    candidates: [], seen: new Set(), serverReady: false, invitationRequested: false,
    polling: false, flushing: false, failures: 0, connected: false, closed: false,
    connectedReported: false, reportingConnection: false,
    acceptedConfirmed: false, timer: null, disconnectTimer: null,
  }), []);

  const start = useCallback(async (peer, callType) => {
    if (!enabled || busyRef.current || sessionRef.current || !peer?._id || !["audio", "video"].includes(callType)) return;
    if (!navigator.mediaDevices?.getUserMedia || typeof RTCPeerConnection === "undefined" || !globalThis.crypto?.getRandomValues) {
      onError("Calling is not supported in this browser. Try a current browser over HTTPS.");
      return;
    }
    const session = createSession(makeId(), peer, callType, "outgoing");
    busyRef.current = true;
    sessionRef.current = session;
    incomingRef.current = null;
    setIncoming(null);
    setCall({ id: session.id, peer, callType, direction: "outgoing", phase: "preparing", localStream: null, remoteStream: null, relayConfigured: null });
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true, video: callType === "video" });
      if (session.closed) { stopStream(stream); return; }
      session.localStream = stream;
      updateCall(session, { localStream: stream });
      const config = await axiosSecure.get("/forum/calls/config");
      if (session.closed) return;
      if (!Array.isArray(config.data?.iceServers)) throw new Error("Missing call configuration");
      updateCall(session, { relayConfigured: config.data.relayConfigured === true });
      const pc = preparePeer(session, config.data.iceServers);
      const offer = await pc.createOffer();
      await pc.setLocalDescription(offer);
      if (session.closed) return;
      session.invitationRequested = true;
      const response = await axiosSecure.post("/forum/calls", { id: session.id, receiverId: peer._id, callType, offer: pc.localDescription.sdp });
      if (session.closed) {
        axiosSecure.post(`/forum/calls/${encodeURIComponent(session.id)}/end`, {}, { skipAuthRedirect: true }).catch(() => {});
        return;
      }
      if (!["ringing", "accepted"].includes(response.data?.call?.status)) throw new Error("Invitation is no longer active");
      session.serverReady = true;
      updateCall(session, { phase: "ringing" });
      session.timer = setInterval(() => pollCall(session), 2000);
      pollCall(session);
      flushCandidates(session);
    } catch (err) {
      if (!session.closed) {
        const denied = err?.name === "NotAllowedError" || err?.name === "PermissionDeniedError";
        finish(session, { error: denied ? "Camera or microphone permission was denied. Allow access to place a call." : getError(err, "Could not start the call. Please try again.") });
      }
    }
  }, [axiosSecure, createSession, finish, flushCandidates, onError, pollCall, preparePeer, updateCall, enabled]);

  const accept = useCallback(async () => {
    const invitation = incomingRef.current;
    if (!enabled || !invitation || busyRef.current || sessionRef.current) return;
    if (!navigator.mediaDevices?.getUserMedia || typeof RTCPeerConnection === "undefined" || !globalThis.crypto?.getRandomValues) {
      onError("Calling is not supported in this browser. Try a current browser over HTTPS.");
      return;
    }
    const session = createSession(invitation.id, invitation.peer, invitation.callType, "incoming");
    session.invitationRequested = true;
    busyRef.current = true;
    sessionRef.current = session;
    incomingRef.current = null;
    setIncoming(null);
    setCall({ id: session.id, peer: session.peer, callType: session.callType, direction: "incoming", phase: "preparing", localStream: null, remoteStream: null, relayConfigured: null });
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true, video: session.callType === "video" });
      if (session.closed) { stopStream(stream); return; }
      session.localStream = stream;
      updateCall(session, { localStream: stream });
      const config = await axiosSecure.get("/forum/calls/config");
      if (session.closed) return;
      if (!Array.isArray(config.data?.iceServers)) throw new Error("Missing call configuration");
      updateCall(session, { relayConfigured: config.data.relayConfigured === true });
      const pc = preparePeer(session, config.data.iceServers);
      await pc.setRemoteDescription({ type: "offer", sdp: invitation.offer });
      await applyCandidates(session, invitation.candidates);
      const answer = await pc.createAnswer();
      await pc.setLocalDescription(answer);
      if (session.closed) return;
      await axiosSecure.post(`/forum/calls/${encodeURIComponent(session.id)}/accept`, { answer: pc.localDescription.sdp });
      session.acceptedConfirmed = true;
      if (session.closed) {
        axiosSecure.post(`/forum/calls/${encodeURIComponent(session.id)}/end`, {}, { skipAuthRedirect: true }).catch(() => {});
        return;
      }
      session.serverReady = true;
      updateCall(session, { phase: session.connected ? "connected" : "connecting" });
      session.timer = setInterval(() => pollCall(session), 2000);
      pollCall(session);
      flushCandidates(session);
    } catch (err) {
      if (!session.closed) {
        const denied = err?.name === "NotAllowedError" || err?.name === "PermissionDeniedError";
        finish(session, { error: denied ? "Camera or microphone permission was denied. Allow access to answer a call." : getError(err, "Could not answer the call. Please try again.") });
      }
    }
  }, [applyCandidates, axiosSecure, createSession, finish, flushCandidates, onError, pollCall, preparePeer, updateCall, enabled]);

  const decline = useCallback(async () => {
    const invitation = incomingRef.current;
    if (!invitation || busyRef.current) return;
    incomingRef.current = null;
    setIncoming(null);
    busyRef.current = true;
    try { await axiosSecure.post(`/forum/calls/${encodeURIComponent(invitation.id)}/decline`, {}, { skipAuthRedirect: true }); }
    catch { if (mountedRef.current) onError("Could not decline the invitation. It will expire shortly."); }
    finally { busyRef.current = false; }
  }, [axiosSecure, onError]);

  const end = useCallback(() => {
    if (sessionRef.current) finish(sessionRef.current, { notice: "Call ended. No points were charged." });
  }, [finish]);

  const toggleMic = useCallback(() => {
    const tracks = sessionRef.current?.localStream?.getAudioTracks() || [];
    if (!tracks.length) return;
    const enabled = !tracks[0].enabled;
    tracks.forEach((track) => { track.enabled = enabled; });
    setMicOn(enabled);
  }, []);
  const toggleCamera = useCallback(() => {
    const tracks = sessionRef.current?.localStream?.getVideoTracks() || [];
    if (!tracks.length) return;
    const enabled = !tracks[0].enabled;
    tracks.forEach((track) => { track.enabled = enabled; });
    setCameraOn(enabled);
  }, []);

  return { call, incoming, micOn, cameraOn, start, accept, decline, end, toggleMic, toggleCamera };
}
