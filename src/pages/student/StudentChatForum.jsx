import { useState, useEffect, useRef } from "react";
import { Link, useSearchParams } from "react-router";
import useAxiosSecure from "../../hooks/useAxiosSecure";
import useAuth from "../../hooks/useAuth";
import useForumCalling from "../../hooks/useForumCalling";
import ForumCallOverlay from "../../components/common/ForumCallOverlay";
import { playMessageSound, showBrowserNotification } from "../../utils/sound";
import { canUse, onConsentChange, openCookieSettings } from "../../utils/cookieConsent";

/* Academy Messenger — premium member-to-member chat.
 * The camera check is local and free; real two-way calls are free too.
 * We do not invent presence, read receipts or typing indicators.
 */

const TEXT_COST = 1;
const AUDIO_COST = 5;
const RECORD_CAP_SECONDS = 120;

const QUICK_OPENERS = [
  "Hello! Ready for tomorrow's class?",
  "Can we go over question 3 together?",
  "Proofreading my assignment intro — got 5 minutes?",
];

const TOP_UP_TIERS = [
  {
    id: "starter",
    name: "Starter Pack",
    points: 200,
    price: "₦1,000",
    perPoint: "₦5.00 / point",
    perk: "Up to 200 texts or 40 voice notes",
    accent: "from-zinc-700 to-zinc-800",
    ring: "border-white/10",
    tag: null,
  },
  {
    id: "pro",
    name: "Pro Community Pack",
    points: 600,
    price: "₦2,500",
    perPoint: "₦4.17 / point",
    perk: "≈600 texts or 120 voice notes · best value for daily chatters",
    accent: "from-amber-500 to-amber-600",
    ring: "border-amber-500/50",
    tag: "BETTER VALUE",
  },
  {
    id: "elite",
    name: "Elite Networker Pack",
    points: 1500,
    price: "₦5,000",
    perPoint: "₦3.33 / point",
    perk: "≈1,500 texts or 300 voice notes · mentors & power users",
    accent: "from-purple-600 to-purple-800",
    ring: "border-purple-500/40",
    tag: "BEST RATE",
  },
];

const fmtTime = (iso) => {
  const date = new Date(iso);
  if (!iso || Number.isNaN(date.getTime())) return "";
  return date.toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" });
};

const fmtDay = (iso) => {
  const d = new Date(iso);
  if (!iso || Number.isNaN(d.getTime())) return "";
  const today = new Date();
  const startOf = (x) => new Date(x.getFullYear(), x.getMonth(), x.getDate()).getTime();
  const diffDays = Math.round((startOf(today) - startOf(d)) / 86400000);
  if (diffDays === 0) return "Today";
  if (diffDays === 1) return "Yesterday";
  return d.toLocaleDateString([], { weekday: "short", month: "short", day: "numeric" });
};

const fmtDuration = (totalSeconds) => {
  const s = Math.max(0, Math.floor(totalSeconds));
  const m = Math.floor(s / 60);
  return `${m}:${String(s % 60).padStart(2, "0")}`;
};

const senderIdOf = (m) => {
  const s = m?.sender;
  if (s && typeof s === "object") return s._id || s.id || s.uid;
  return s;
};

const sameId = (a, b) => a != null && b != null && String(a) === String(b);
const editRevisionOf = (m) => Number.isSafeInteger(m?.editRevision) && m.editRevision >= 0 ? m.editRevision : 0;

const sameMessage = (a, b) =>
  !!b && a._id === b._id && a.content === b.content && a.messageType === b.messageType &&
  a.createdAt === b.createdAt && a.editedAt === b.editedAt && editRevisionOf(a) === editRevisionOf(b) &&
  sameId(senderIdOf(a), senderIdOf(b));

const readBlobAsDataUrl = (blob) => new Promise((resolve, reject) => {
  const reader = new FileReader();
  reader.onload = () => typeof reader.result === "string" ? resolve(reader.result) : reject(new Error("Could not read the voice note."));
  reader.onerror = () => reject(new Error("Could not read the voice note."));
  reader.onabort = () => reject(new Error("Could not read the voice note."));
  reader.readAsDataURL(blob);
});

const clearChatPreferenceStorage = () => {
  try {
    const keys = [];
    for (let i = 0; i < localStorage.length; i += 1) {
      const key = localStorage.key(i);
      if (key?.startsWith("cha_chat_mute_v1_") || key?.startsWith("cha_chat_pins_v1_")) keys.push(key);
    }
    keys.forEach((key) => localStorage.removeItem(key));
  } catch { /* storage unavailable */ }
};

const CoinIcon = ({ className = "w-6 h-6" }) => (
  <svg viewBox="0 0 24 24" fill="none" className={className} aria-hidden="true">
    <circle cx="12" cy="12" r="10" fill="url(#cha-coin)" stroke="#b45309" strokeWidth="1.2" />
    <circle cx="12" cy="12" r="6.6" stroke="#78350f" strokeWidth="1.1" strokeDasharray="2 2" opacity="0.85" />
    <path d="M9.6 17V7h3.5a3.2 3.2 0 0 1 0 6.4H9.6" stroke="#451a03" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" />
    <defs>
      <linearGradient id="cha-coin" x1="4" y1="4" x2="20" y2="20">
        <stop stopColor="#fde68a" />
        <stop offset="0.5" stopColor="#fbbf24" />
        <stop offset="1" stopColor="#d97706" />
      </linearGradient>
    </defs>
  </svg>
);

const WaveformIcon = ({ bars = 4, tone = "text-amber-500" }) => (
  <span className={`flex items-end gap-[2px] h-3.5 ${tone}`} aria-hidden="true">
    {[0, 1, 2, 3].slice(0, bars).map((i) => (
      <span
        key={i}
        className="w-[3px] rounded-full bg-current inline-block animate-pulse"
        style={{ height: `${[10, 16, 8, 14][i]}px`, animationDelay: `${i * 120}ms` }}
      />
    ))}
  </span>
);

export default function StudentChatForum() {
  const { user } = useAuth();
  const axiosSecure = useAxiosSecure();
  const [searchParams, setSearchParams] = useSearchParams();

  const [serverUserId, setServerUserId] = useState(null);
  const myId = serverUserId || user?._id || user?.uid || user?.id;

  const [searchQuery, setSearchQuery] = useState("");
  const [roleFilter, setRoleFilter] = useState("all");
  const [searchResults, setSearchResults] = useState([]);
  const [hasMoreMembers, setHasMoreMembers] = useState(false);
  const [isSearching, setIsSearching] = useState(true);
  const [activePeer, setActivePeer] = useState(null);
  const [messages, setMessages] = useState([]);
  const [historyLoading, setHistoryLoading] = useState(false);
  const [historyRefresh, setHistoryRefresh] = useState(0);
  const [inputMsg, setInputMsg] = useState("");
  const [editingMessage, setEditingMessage] = useState(null);
  const [deleteTarget, setDeleteTarget] = useState(null);
  const [deleteError, setDeleteError] = useState("");
  const [messageActionBusy, setMessageActionBusy] = useState(false);
  const [points, setPoints] = useState(user?.points ?? null);
  const [unlimitedChat, setUnlimitedChat] = useState(user?.unlimitedChat === true || user?.role === "admin");
  const [copied, setCopied] = useState(false);
  const [errorMessage, setErrorMessage] = useState("");
  const [successMessage, setSuccessMessage] = useState("");
  const [showTopUpModal, setShowTopUpModal] = useState(false);
  const [topupLoading, setTopupLoading] = useState(false);
  const [isSending, setIsSending] = useState(false);
  const [isPreparingRecording, setIsPreparingRecording] = useState(false);
  const [isRecording, setIsRecording] = useState(false);
  const [recordSeconds, setRecordSeconds] = useState(0);
  const [isCameraCheck, setIsCameraCheck] = useState(false);
  const [isCameraLoading, setIsCameraLoading] = useState(false);
  const [muted, setMuted] = useState(false);
  const [pins, setPins] = useState({});
  const [preferencesAllowed, setPreferencesAllowed] = useState(() => canUse("preferences"));
  const [showMobileInbox, setShowMobileInbox] = useState(true);
  const [jumpToBottomVisible, setJumpToBottomVisible] = useState(false);
  const calling = useForumCalling(axiosSecure, setErrorMessage, setSuccessMessage);
  const callOverlayVisible = !!(calling.call || calling.incoming);

  const mountedRef = useRef(false);
  const activePeerIdRef = useRef(null);
  const recordingRef = useRef(null);
  const recordingRequestRef = useRef(0);
  const recordingPendingRef = useRef(false);
  const cameraRequestRef = useRef(0);
  const cameraPendingRef = useRef(false);
  const topupBusyRef = useRef(false);
  const mutedRef = useRef(false);
  const pinsRef = useRef({});
  const sendingRef = useRef(false);
  const messageActionBusyRef = useRef(false);
  const messageRevisionRef = useRef(0);
  const verifiedReferenceRef = useRef(null);
  const deleteDialogRef = useRef(null);
  const deleteCancelRef = useRef(null);
  const editFormRef = useRef(null);
  const localVideoRef = useRef(null);
  const mediaStreamRef = useRef(null);
  const messagesContainerRef = useRef(null);
  const composerRef = useRef(null);
  const topupDialogRef = useRef(null);
  const closeTopupRef = useRef(null);
  const recordTimerRef = useRef(null);
  const isAtBottomRef = useRef(true);
  const lastReadCountRef = useRef(0);
  const knownMessageIdsRef = useRef(null);

  // An unknown balance is not the same as a free 200 points. The server remains
  // authoritative; clamp negative display values without inventing a balance.
  const knownBalance = points !== null && points !== undefined && points !== "" && Number.isFinite(Number(points));
  const balance = knownBalance ? Math.max(0, Number(points)) : null;
  const hasNegativeBalance = knownBalance && Number(points) < 0 && !unlimitedChat;
  const balanceLabel = balance === null ? "—" : balance;

  /* Always release local devices, and discard an unfinished recording on exit. */
  useEffect(() => {
    mountedRef.current = true;
    return () => {
      mountedRef.current = false;
      recordingRequestRef.current += 1;
      cameraRequestRef.current += 1;
      if (recordTimerRef.current) clearInterval(recordTimerRef.current);
      const session = recordingRef.current;
      if (session) {
        session.send = false;
        try { if (session.recorder.state !== "inactive") session.recorder.stop(); } catch { /* already stopped */ }
        session.stream.getTracks().forEach((track) => track.stop());
        recordingRef.current = null;
      }
      if (mediaStreamRef.current) mediaStreamRef.current.getTracks().forEach((track) => track.stop());
      mediaStreamRef.current = null;
    };
  }, []);

  /* Pins and the chat mute are optional preferences, scoped to the signed-in member. */
  useEffect(() => {
    const muteKey = myId ? `cha_chat_mute_v1_${encodeURIComponent(String(myId))}` : null;
    const pinsKey = myId ? `cha_chat_pins_v1_${encodeURIComponent(String(myId))}` : null;
    const allowed = canUse("preferences");
    setPreferencesAllowed(allowed);
    if (!allowed) clearChatPreferenceStorage();
    let savedMute = false;
    let savedPins = {};
    if (allowed && muteKey && pinsKey) {
      try {
        savedMute = localStorage.getItem(muteKey) === "1";
        const parsed = JSON.parse(localStorage.getItem(pinsKey) || "{}");
        if (parsed && typeof parsed === "object" && !Array.isArray(parsed)) savedPins = parsed;
      } catch { /* unavailable or invalid storage: use session defaults */ }
    }
    mutedRef.current = savedMute;
    pinsRef.current = savedPins;
    setMuted(savedMute);
    setPins(savedPins);

    return onConsentChange((consent) => {
      const nextAllowed = consent?.preferences === true;
      setPreferencesAllowed(nextAllowed);
      if (!nextAllowed) {
        clearChatPreferenceStorage();
        return;
      }
      if (!muteKey || !pinsKey) return;
      try {
        localStorage.setItem(muteKey, mutedRef.current ? "1" : "0");
        localStorage.setItem(pinsKey, JSON.stringify(pinsRef.current));
      } catch { /* preferences remain available for this session */ }
    });
  }, [myId]);

  useEffect(() => {
    // Only the foreground dialog may trap focus. The top-up dialog is hidden
    // temporarily while a call invitation or session is on screen.
    if (!showTopUpModal || callOverlayVisible) return undefined;
    const previousFocus = document.activeElement;
    closeTopupRef.current?.focus();
    const handleDialogKeys = (event) => {
      if (event.key === "Escape") { setShowTopUpModal(false); return; }
      if (event.key !== "Tab" || !topupDialogRef.current) return;
      const controls = [...topupDialogRef.current.querySelectorAll("button:not(:disabled), a[href], input:not(:disabled), [tabindex]:not([tabindex='-1'])")];
      if (!controls.length) return;
      const first = controls[0];
      const last = controls[controls.length - 1];
      if (event.shiftKey && document.activeElement === first) { event.preventDefault(); last.focus(); }
      else if (!event.shiftKey && document.activeElement === last) { event.preventDefault(); first.focus(); }
    };
    window.addEventListener("keydown", handleDialogKeys);
    return () => {
      window.removeEventListener("keydown", handleDialogKeys);
      if (previousFocus?.isConnected && typeof previousFocus.focus === "function") previousFocus.focus();
    };
  }, [showTopUpModal, callOverlayVisible]);

  // A deletion must be an explicit choice, usable with keyboard or touch. A
  // call invitation and the existing top-up dialog take focus precedence.
  useEffect(() => {
    if (!deleteTarget || showTopUpModal || callOverlayVisible) return undefined;
    const previousFocus = document.activeElement;
    deleteCancelRef.current?.focus();
    const handleDialogKeys = (event) => {
      if (event.key === "Escape" && !messageActionBusyRef.current) {
        setDeleteTarget(null);
        return;
      }
      if (event.key !== "Tab" || !deleteDialogRef.current) return;
      const controls = [...deleteDialogRef.current.querySelectorAll("button:not(:disabled), a[href], input:not(:disabled), textarea:not(:disabled), [tabindex]:not([tabindex='-1'])")];
      if (!controls.length) { event.preventDefault(); deleteDialogRef.current.focus(); return; }
      const first = controls[0];
      const last = controls[controls.length - 1];
      if (event.shiftKey && document.activeElement === first) { event.preventDefault(); last.focus(); }
      else if (!event.shiftKey && document.activeElement === last) { event.preventDefault(); first.focus(); }
    };
    window.addEventListener("keydown", handleDialogKeys);
    return () => {
      window.removeEventListener("keydown", handleDialogKeys);
      if (previousFocus?.isConnected && typeof previousFocus.focus === "function") previousFocus.focus();
    };
  }, [deleteTarget, showTopUpModal, callOverlayVisible]);

  useEffect(() => {
    if (isCameraCheck && localVideoRef.current && mediaStreamRef.current) {
      localVideoRef.current.srcObject = mediaStreamRef.current;
    }
  }, [isCameraCheck]);

  /* Leave errors visible until dismissed; success notices fade after 6s. */
  useEffect(() => {
    if (!successMessage) return undefined;
    const t = setTimeout(() => setSuccessMessage(""), 6000);
    return () => clearTimeout(t);
  }, [successMessage]);

  const scrollToBottom = (behavior = "smooth") => {
    const container = messagesContainerRef.current;
    if (container) container.scrollTo({ top: container.scrollHeight, behavior });
  };

  useEffect(() => {
    if (isAtBottomRef.current) {
      scrollToBottom("auto");
      lastReadCountRef.current = messages.length;
    } else if (messages.length > lastReadCountRef.current) {
      setJumpToBottomVisible(true);
    }
  }, [messages]);

  /* Grow composer textarea with content */
  useEffect(() => {
    const el = composerRef.current;
    if (!el) return;
    el.style.height = "auto";
    el.style.height = `${Math.min(140, Math.max(44, el.scrollHeight))}px`;
  }, [inputMsg, activePeer, isRecording, showMobileInbox]);

  // Keep the edit controls visible above the composer, especially on phones,
  // without scrolling the surrounding dashboard page.
  useEffect(() => {
    const container = messagesContainerRef.current;
    const form = editFormRef.current;
    if (!container || !form || !container.clientHeight) return;
    const viewport = container.getBoundingClientRect();
    const editor = form.getBoundingClientRect();
    if (editor.bottom > viewport.bottom - 8) container.scrollTop += editor.bottom - viewport.bottom + 8;
    else if (editor.top < viewport.top + 8) container.scrollTop -= viewport.top - editor.top + 8;
  }, [editingMessage?.id, editingMessage?.conflicted, messages, showMobileInbox]);

  /* Verify a Paystack return once per reference, including in React StrictMode. */
  useEffect(() => {
    if (searchParams.get("topup") !== "success") return;
    const reference = searchParams.get("reference") || searchParams.get("trxref");
    if (!reference) {
      setErrorMessage("Payment reference is missing. If you were charged, contact support before paying again.");
      return;
    }
    if (verifiedReferenceRef.current === reference) return;
    verifiedReferenceRef.current = reference;
    const verifyTopup = async () => {
      setTopupLoading(true);
      try {
        const res = await axiosSecure.get(`/forum/topup/verify/${encodeURIComponent(reference)}`);
        if (res.data?.success === false) throw new Error(res.data?.message || "Could not verify payment.");
        if (!mountedRef.current) return;
        messageRevisionRef.current += 1;
        if (res.data?.newBalance !== undefined) setPoints(res.data.newBalance);
        setSuccessMessage(res.data?.message || "Chat points added successfully.");
        setSearchParams((previous) => {
          const next = new URLSearchParams(previous);
          next.delete("topup");
          next.delete("reference");
          next.delete("trxref");
          return next;
        }, { replace: true });
      } catch (err) {
        if (mountedRef.current) setErrorMessage(err.response?.data?.error || err.response?.data?.message || "Payment could not be verified. If you were charged, contact support before paying again.");
      } finally {
        if (mountedRef.current) setTopupLoading(false);
      }
    };
    verifyTopup();
  }, [searchParams, setSearchParams, axiosSecure]);

  /* Ignore stale search responses when the user types or changes filters quickly. */
  useEffect(() => {
    let cancelled = false;
    setIsSearching(true);
    const fetchUsers = async () => {
      const revision = messageRevisionRef.current;
      try {
        const params = new URLSearchParams({ query: searchQuery, role: roleFilter });
        const res = await axiosSecure.get(`/forum/search?${params}`);
        if (cancelled) return;
        const data = Array.isArray(res.data?.data) ? res.data.data : [];
        const filtered = roleFilter === "all" ? data : data.filter((p) => String(p.role || "student").toLowerCase() === roleFilter);
        setSearchResults(filtered);
        setHasMoreMembers(res.data?.hasMore === true);
        if (res.data?.currentUser?._id) setServerUserId(res.data.currentUser._id);
        if (!sendingRef.current && revision === messageRevisionRef.current) {
          const serverPoints = res.data?.points ?? res.data?.currentUser?.points;
          if (serverPoints !== undefined && serverPoints !== null) setPoints(serverPoints);
          if (res.data?.unlimitedChat !== undefined) setUnlimitedChat(!!res.data.unlimitedChat);
        }
      } catch (err) {
        if (!cancelled) setErrorMessage(err.response?.data?.error || "Failed to search members.");
      } finally {
        if (!cancelled) setIsSearching(false);
      }
    };
    const timer = setTimeout(fetchUsers, 300);
    return () => { cancelled = true; clearTimeout(timer); };
  }, [searchQuery, roleFilter, axiosSecure]);

  /* Never apply a history response started before a send, edit, or deletion. */
  useEffect(() => {
    if (!activePeer) return undefined;
    let cancelled = false;
    let loading = false;
    const loadConversation = async () => {
      if (loading || sendingRef.current || messageActionBusyRef.current) return;
      loading = true;
      const revision = messageRevisionRef.current;
      try {
        const res = await axiosSecure.get(`/forum/history/${encodeURIComponent(activePeer._id)}`);
        if (cancelled || sendingRef.current || messageActionBusyRef.current || revision !== messageRevisionRef.current) return;
        const fetched = Array.isArray(res.data?.data) ? res.data.data : [];
        const knownIds = knownMessageIdsRef.current;
        const hasNewIncoming = knownIds && fetched.some((m) => m._id && !knownIds.has(String(m._id)) && senderIdOf(m) && !sameId(senderIdOf(m), myId));
        if (hasNewIncoming) {
          if (!muted) playMessageSound();
          showBrowserNotification("New message", `${activePeer?.name || "Someone"} sent you a message`);
        }
        const nextKnownIds = knownIds || new Set();
        fetched.forEach((m) => { if (m._id) nextKnownIds.add(String(m._id)); });
        knownMessageIdsRef.current = nextKnownIds;
        setMessages((prev) => prev.length === fetched.length && prev.every((m, i) => sameMessage(m, fetched[i])) ? prev : fetched);
        if (res.data?.currentUserId) setServerUserId(res.data.currentUserId);
        if (res.data?.points !== undefined) setPoints(res.data.points);
        if (res.data?.unlimitedChat !== undefined) setUnlimitedChat(!!res.data.unlimitedChat);
      } catch (err) {
        if (!cancelled && revision === messageRevisionRef.current) setErrorMessage(err.response?.data?.error || "Failed to load messages.");
      } finally {
        loading = false;
        if (!cancelled) setHistoryLoading(false);
      }
    };
    loadConversation();
    const interval = setInterval(loadConversation, 5000);
    return () => {
      cancelled = true;
      clearInterval(interval);
    };
  }, [activePeer, axiosSecure, myId, muted, historyRefresh]);

  const toggleMute = () => {
    const next = !mutedRef.current;
    mutedRef.current = next;
    setMuted(next);
    if (myId && canUse("preferences")) {
      try { localStorage.setItem(`cha_chat_mute_v1_${encodeURIComponent(String(myId))}`, next ? "1" : "0"); } catch { /* session only */ }
    }
  };

  const togglePin = (peerId) => {
    const next = { ...pinsRef.current, [peerId]: !pinsRef.current[peerId] };
    if (!next[peerId]) delete next[peerId];
    pinsRef.current = next;
    setPins(next);
    if (myId && canUse("preferences")) {
      try { localStorage.setItem(`cha_chat_pins_v1_${encodeURIComponent(String(myId))}`, JSON.stringify(next)); } catch { /* session only */ }
    }
  };

  const sortedResults = [...searchResults].sort((a, b) => {
    const pa = pins[a._id] ? 1 : 0;
    const pb = pins[b._id] ? 1 : 0;
    return pb - pa;
  });

  // A synchronous lock prevents double-clicks/Enter from sending and charging twice.
  const beginSend = () => {
    if (sendingRef.current) return false;
    sendingRef.current = true;
    messageRevisionRef.current += 1;
    setIsSending(true);
    return true;
  };

  const finishSend = () => {
    messageRevisionRef.current += 1;
    sendingRef.current = false;
    if (mountedRef.current) {
      setIsSending(false);
      // Refresh immediately, including if the member switched conversations.
      setHistoryRefresh((value) => value + 1);
    }
  };

  // Synchronous lock plus the shared revision prevents duplicate mutations and
  // stops an older poll from restoring a message after an edit or deletion.
  const beginMessageAction = () => {
    if (messageActionBusyRef.current) return false;
    messageActionBusyRef.current = true;
    messageRevisionRef.current += 1;
    setMessageActionBusy(true);
    return true;
  };

  const finishMessageAction = () => {
    messageRevisionRef.current += 1;
    messageActionBusyRef.current = false;
    if (mountedRef.current) {
      setMessageActionBusy(false);
      setHistoryRefresh((value) => value + 1);
    }
  };

  const startEditingMessage = (message) => {
    if (!activePeer || !message?._id || !sameId(senderIdOf(message), myId) ||
      (message.messageType != null && message.messageType !== "text") ||
      editingMessage || messageActionBusyRef.current) return;
    setErrorMessage("");
    setSuccessMessage("");
    setEditingMessage({
      id: message._id,
      peerId: activePeer._id,
      original: message.content || "",
      draft: message.content || "",
      revision: editRevisionOf(message),
      conflicted: false,
    });
  };

  const saveEditedMessage = async (event) => {
    event.preventDefault();
    const target = editingMessage;
    const current = target && messages.find((m) => sameId(m._id, target.id));
    if (!target || !sameId(activePeerIdRef.current, target.peerId) || !current || target.conflicted ||
      editRevisionOf(current) !== target.revision || !target.draft.trim() || target.draft.trim().length > 10000 ||
      !beginMessageAction()) return;
    try {
      setErrorMessage("");
      const res = await axiosSecure.patch(`/forum/message/${encodeURIComponent(target.id)}`, {
        content: target.draft.trim(), revision: target.revision,
      });
      const saved = res.data?.message;
      if (res.data?.success !== true || !sameId(saved?._id, target.id)) throw new Error("Unconfirmed edit");
      if (!mountedRef.current) return;
      if (sameId(activePeerIdRef.current, target.peerId)) {
        setMessages((prev) => prev.map((m) => sameId(m._id, target.id) ? { ...m, ...saved } : m));
        setSuccessMessage("Message updated for both members. No extra points charged.");
      }
      setEditingMessage((currentEdit) => currentEdit && sameId(currentEdit.id, target.id) && sameId(currentEdit.peerId, target.peerId) ? null : currentEdit);
    } catch (err) {
      if (mountedRef.current && sameId(activePeerIdRef.current, target.peerId)) {
        if (err.response?.status === 409) {
          setEditingMessage((currentEdit) => currentEdit && sameId(currentEdit.id, target.id) ? { ...currentEdit, conflicted: true } : currentEdit);
        }
        setErrorMessage(err.response?.data?.error || "Could not confirm the edit. Check the conversation before retrying.");
      }
    } finally {
      finishMessageAction();
    }
  };

  const openDeleteMessage = (message) => {
    if (!activePeer || !message?._id || !sameId(senderIdOf(message), myId) || editingMessage || messageActionBusyRef.current) return;
    setErrorMessage("");
    setSuccessMessage("");
    setDeleteError("");
    setDeleteTarget({ id: message._id, peerId: activePeer._id, isAudio: message.messageType === "audio" });
  };

  const deleteMessage = async (scope) => {
    const target = deleteTarget;
    if (!target || !["me", "everyone"].includes(scope) || !beginMessageAction()) return;
    try {
      setDeleteError("");
      const res = await axiosSecure.delete(`/forum/message/${encodeURIComponent(target.id)}?scope=${scope}`);
      if (res.data?.success !== true) throw new Error("Unconfirmed deletion");
      if (!mountedRef.current) return;
      if (sameId(activePeerIdRef.current, target.peerId)) {
        setMessages((prev) => prev.filter((m) => !sameId(m._id, target.id)));
        setSuccessMessage(scope === "me" ? "Deleted from your view. The other member can still see it." : "Deleted for both members in Messenger.");
      }
      setDeleteTarget((currentTarget) => currentTarget && sameId(currentTarget.id, target.id) ? null : currentTarget);
    } catch (err) {
      if (mountedRef.current && sameId(activePeerIdRef.current, target.peerId)) {
        setDeleteError(err.response?.data?.error || "Could not confirm deletion. Check the conversation before retrying.");
      }
    } finally {
      finishMessageAction();
    }
  };

  const postMessage = async (peerId, content, messageType) => {
    const res = await axiosSecure.post("/forum/message", { receiverId: peerId, content, messageType });
    if (res.data?.success === false) throw new Error(res.data?.message || "Message was not sent.");
    if (!mountedRef.current) return;
    const saved = res.data?.message && typeof res.data.message === "object" ? res.data.message : {};
    const sent = {
      ...saved,
      sender: saved.sender ?? myId,
      content: saved.content ?? content,
      messageType: saved.messageType ?? messageType,
      createdAt: saved.createdAt ?? new Date().toISOString(),
    };
    if (sameId(activePeerIdRef.current, peerId)) {
      setMessages((prev) => sent._id && prev.some((m) => sameId(m._id, sent._id)) ? prev : [...prev, sent]);
    }
    if (res.data?.remainingPoints !== undefined) setPoints(res.data.remainingPoints);
    if (res.data?.unlimitedChat !== undefined) setUnlimitedChat(!!res.data.unlimitedChat);
  };

  const showSendError = (err, fallback) => {
    const details = err.response?.data;
    if (details?.code === "INSUFFICIENT_CHAT_POINTS") {
      if (details.points !== undefined) setPoints(details.points);
      setShowTopUpModal(true);
    }
    setErrorMessage(details?.error || details?.message || fallback);
  };

  const sendText = async () => {
    if (!inputMsg.trim() || !activePeer || recordingPendingRef.current || recordingRef.current || sendingRef.current) return;
    if (!unlimitedChat && balance !== null && balance < TEXT_COST) {
      setShowTopUpModal(true);
      return;
    }
    if (!beginSend()) return;
    const peerId = activePeer._id;
    const draft = inputMsg;
    try {
      setErrorMessage("");
      await postMessage(peerId, draft.trim(), "text");
      if (mountedRef.current && sameId(activePeerIdRef.current, peerId)) {
        setInputMsg((current) => current === draft ? "" : current);
      }
    } catch (err) {
      if (mountedRef.current) showSendError(err, err.response ? "Message was not sent." : "Could not confirm the message. Check this conversation before retrying.");
    } finally {
      finishSend();
    }
  };

  const handleSendMessage = (e) => {
    e.preventDefault();
    sendText();
  };

  const handleComposerKeyDown = (e) => {
    if (e.key === "Enter" && !e.shiftKey && !e.nativeEvent.isComposing) {
      e.preventDefault();
      sendText();
    }
  };

  const cancelRecording = () => {
    recordingRequestRef.current += 1;
    recordingPendingRef.current = false;
    setIsPreparingRecording(false);
    if (recordTimerRef.current) clearInterval(recordTimerRef.current);
    recordTimerRef.current = null;
    const session = recordingRef.current;
    recordingRef.current = null;
    if (session) {
      session.send = false;
      try { if (session.recorder.state !== "inactive") session.recorder.stop(); } catch { /* already stopped */ }
      session.stream.getTracks().forEach((track) => track.stop());
    }
    setIsRecording(false);
    setRecordSeconds(0);
  };

  const stopRecordAndMaybeSend = () => {
    const session = recordingRef.current;
    if (!session || session.recorder.state === "inactive" || !beginSend()) return;
    session.send = true;
    session.locked = true;
    recordingRef.current = null;
    if (recordTimerRef.current) clearInterval(recordTimerRef.current);
    recordTimerRef.current = null;
    setIsRecording(false);
    setRecordSeconds(0);
    try {
      session.recorder.stop();
    } catch {
      session.send = false;
      session.stream.getTracks().forEach((track) => track.stop());
      session.locked = false;
      finishSend();
      setErrorMessage("Could not finish the voice note. Please try again.");
    }
  };

  const startRecordingAudio = async () => {
    if (!activePeer || recordingRef.current || recordingPendingRef.current || sendingRef.current) return;
    if (!unlimitedChat && balance !== null && balance < AUDIO_COST) {
      setShowTopUpModal(true);
      return;
    }
    if (!navigator.mediaDevices?.getUserMedia || typeof MediaRecorder === "undefined") {
      setErrorMessage("Voice recording is not available in this browser.");
      return;
    }
    const peerId = activePeer._id;
    const requestId = ++recordingRequestRef.current;
    recordingPendingRef.current = true;
    setIsPreparingRecording(true);
    setErrorMessage("");
    let stream;
    try {
      stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      if (!mountedRef.current || requestId !== recordingRequestRef.current || !sameId(activePeerIdRef.current, peerId)) {
        stream.getTracks().forEach((track) => track.stop());
        return;
      }
      const recorder = new MediaRecorder(stream, { audioBitsPerSecond: 32000 });
      const session = { recorder, stream, peerId, chunks: [], send: false, locked: false };
      recordingRef.current = session;
      recorder.ondataavailable = (event) => { if (event.data.size > 0) session.chunks.push(event.data); };
      recorder.onstop = async () => {
        stream.getTracks().forEach((track) => track.stop());
        if (recordingRef.current === session) {
          recordingRef.current = null;
          if (recordTimerRef.current) clearInterval(recordTimerRef.current);
          recordTimerRef.current = null;
          if (mountedRef.current) { setIsRecording(false); setRecordSeconds(0); }
        }
        try {
          if (session.send) {
            if (!session.chunks.length) throw new Error("No audio was captured. Please try again.");
            // Preserve the existing audio/webm data-URL shape where WebM is used;
            // other browsers may record a different, natively supported format.
            const mimeType = (recorder.mimeType || session.chunks[0].type || "audio/webm").split(";")[0];
            const blob = new Blob(session.chunks, { type: mimeType });
            await postMessage(session.peerId, await readBlobAsDataUrl(blob), "audio");
          }
        } catch (err) {
          if (mountedRef.current) showSendError(err, err.message?.includes("audio") || err.message?.includes("voice note") ? err.message : "Could not confirm the voice note. Check this conversation before retrying.");
        } finally {
          if (session.locked) { session.locked = false; finishSend(); }
        }
      };
      recorder.onerror = () => {
        session.send = false;
        if (recordingRef.current === session) {
          recordingRef.current = null;
          if (recordTimerRef.current) clearInterval(recordTimerRef.current);
          recordTimerRef.current = null;
          if (mountedRef.current) { setIsRecording(false); setRecordSeconds(0); }
        }
        if (mountedRef.current) setErrorMessage("Recording failed. Please check your microphone and try again.");
        try { if (recorder.state !== "inactive") recorder.stop(); } catch { /* already stopped */ }
        stream.getTracks().forEach((track) => track.stop());
        if (session.locked) { session.locked = false; finishSend(); }
      };
      recorder.start();
      setIsRecording(true);
      setRecordSeconds(0);
      const startedAt = Date.now();
      recordTimerRef.current = setInterval(() => {
        if (recordingRef.current !== session) return;
        const elapsed = Math.floor((Date.now() - startedAt) / 1000);
        if (elapsed >= RECORD_CAP_SECONDS) stopRecordAndMaybeSend();
        else setRecordSeconds(elapsed);
      }, 1000);
    } catch (err) {
      if (stream) stream.getTracks().forEach((track) => track.stop());
      if (recordingRef.current?.stream === stream) recordingRef.current = null;
      if (mountedRef.current && requestId === recordingRequestRef.current) {
        setErrorMessage(err.name === "NotAllowedError" ? "Microphone permission was denied. Allow access in your browser to record." : "Microphone unavailable. Please check your device and browser permissions.");
      }
    } finally {
      if (requestId === recordingRequestRef.current) {
        recordingPendingRef.current = false;
        if (mountedRef.current) setIsPreparingRecording(false);
      }
    }
  };

  const stopCameraCheck = () => {
    cameraRequestRef.current += 1;
    cameraPendingRef.current = false;
    if (mediaStreamRef.current) mediaStreamRef.current.getTracks().forEach((track) => track.stop());
    mediaStreamRef.current = null;
    if (localVideoRef.current) localVideoRef.current.srcObject = null;
    setIsCameraCheck(false);
    setIsCameraLoading(false);
  };

  /* Camera = free local framing check. Nothing leaves the device; no points deducted. */
  const toggleCameraCheck = async () => {
    if (isCameraCheck) { stopCameraCheck(); return; }
    if (cameraPendingRef.current || !activePeer) return;
    if (!navigator.mediaDevices?.getUserMedia) {
      setErrorMessage("Camera preview is not available in this browser.");
      return;
    }
    const peerId = activePeer._id;
    const requestId = ++cameraRequestRef.current;
    cameraPendingRef.current = true;
    setIsCameraLoading(true);
    setErrorMessage("");
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ video: true, audio: false });
      if (!mountedRef.current || requestId !== cameraRequestRef.current || !sameId(activePeerIdRef.current, peerId)) {
        stream.getTracks().forEach((track) => track.stop());
        return;
      }
      mediaStreamRef.current = stream;
      setIsCameraCheck(true);
    } catch (err) {
      if (mountedRef.current && requestId === cameraRequestRef.current) {
        setErrorMessage(err.name === "NotAllowedError" ? "Camera permission was denied. Allow access in your browser to preview." : "Camera unavailable. Please check your device and browser permissions.");
      }
    } finally {
      if (requestId === cameraRequestRef.current) {
        cameraPendingRef.current = false;
        if (mountedRef.current) setIsCameraLoading(false);
      }
    }
  };

  const startPeerCall = (type) => {
    if (!activePeer) return;
    cancelRecording();
    stopCameraCheck();
    setShowTopUpModal(false);
    setErrorMessage("");
    setSuccessMessage("");
    calling.start(activePeer, type);
  };

  const acceptIncomingCall = () => {
    cancelRecording();
    stopCameraCheck();
    setShowTopUpModal(false);
    setErrorMessage("");
    setSuccessMessage("");
    calling.accept();
  };

  const openPeer = (peer) => {
    if (sameId(activePeerIdRef.current, peer._id)) { setShowMobileInbox(false); return; }
    if (messageActionBusyRef.current) { setErrorMessage("Please wait for the message change to finish."); return; }
    if (editingMessage && editingMessage.draft !== editingMessage.original &&
      !window.confirm("Discard your unsaved message edit and switch conversations?")) return;
    setShowMobileInbox(false);
    cancelRecording();
    stopCameraCheck();
    activePeerIdRef.current = peer._id;
    messageRevisionRef.current += 1;
    knownMessageIdsRef.current = null;
    isAtBottomRef.current = true;
    lastReadCountRef.current = 0;
    setJumpToBottomVisible(false);
    setMessages([]);
    setEditingMessage(null);
    setDeleteTarget(null);
    setDeleteError("");
    setHistoryLoading(true);
    setInputMsg("");
    setActivePeer(peer);
  };

  const showInbox = () => {
    cancelRecording();
    stopCameraCheck();
    setShowMobileInbox(true);
  };

  const handleTopup = async (tier) => {
    if (topupBusyRef.current || topupLoading) return;
    topupBusyRef.current = true;
    setTopupLoading(true);
    setErrorMessage("");
    let redirecting = false;
    try {
      const res = await axiosSecure.post("/forum/topup-initialize", { packageTier: tier });
      if (!mountedRef.current) return;
      if (res.data?.success === false) throw new Error(res.data?.message || "Could not initialize top-up.");
      const authorizationUrl = res.data?.authorization_url || res.data?.authorizationUrl;
      if (authorizationUrl) {
        const destination = new URL(authorizationUrl);
        if (destination.protocol !== "https:") throw new Error("Invalid payment checkout URL.");
        window.location.assign(destination.href);
        redirecting = true;
      } else if (res.data?.newBalance !== undefined) {
        // Some authorized accounts are credited immediately without a redirect.
        messageRevisionRef.current += 1;
        setPoints(res.data.newBalance);
        setShowTopUpModal(false);
        setSuccessMessage(res.data?.message || "Chat points added successfully.");
      } else {
        throw new Error("No payment checkout or confirmed balance received.");
      }
    } catch (err) {
      setErrorMessage(err.response?.data?.error || err.response?.data?.message || err.message || "Could not initialize Paystack payment.");
    } finally {
      if (!redirecting) {
        topupBusyRef.current = false;
        if (mountedRef.current) setTopupLoading(false);
      }
    }
  };

  const copyReferral = async () => {
    if (!user?.referralCode) {
      setErrorMessage("Your referral code is not available yet.");
      return;
    }
    const referralLink = `${window.location.origin}/signup?ref=${encodeURIComponent(user.referralCode)}`;
    try {
      await navigator.clipboard.writeText(referralLink);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {
      setErrorMessage("Failed to copy referral link.");
    }
  };

  const roleTone = (role) => {
    const r = String(role || "student").toLowerCase();
    if (r === "admin") return "text-rose-300 border-rose-500/30 bg-rose-500/10";
    if (r === "teacher") return "text-cyan-300 border-cyan-500/30 bg-cyan-500/10";
    return "text-zinc-300 border-white/10 bg-white/5";
  };

  /* Build message rows with day separators */
  const messageRows = [];
  let lastDay = null;
  messages.forEach((m, idx) => {
    const day = fmtDay(m.createdAt);
    if (day && day !== lastDay) {
      messageRows.push({ kind: "day", label: day, key: `day-${idx}` });
      lastDay = day;
    }
    messageRows.push({ kind: "msg", m, idx });
  });

  const dealCostLabel = unlimitedChat ? "∞ plan — messaging, voice notes & calls are free" : `1 Pt per text · 5 Pts per voice note · Calls free${balance === null ? "" : ` · Balance ${balance} Pts`}`;
  const orphanedEdit = editingMessage && sameId(editingMessage.peerId, activePeer?._id) && !historyLoading &&
    !messages.some((m) => sameId(m._id, editingMessage.id));

  return (
    <div className="relative h-[calc(100vh-144px)] h-[calc(100dvh-144px)] md:h-[calc(100vh-80px)] md:h-[calc(100dvh-80px)] bg-[#05070c] text-white flex flex-col rounded-2xl sm:rounded-3xl overflow-hidden border border-amber-500/15 m-2 sm:m-3 shadow-[0_0_60px_-15px_rgba(245,158,11,0.25)]">
      <style>{`
        .chat-scroll::-webkit-scrollbar { width: 6px; }
        .chat-scroll::-webkit-scrollbar-track { background: transparent; }
        .chat-scroll::-webkit-scrollbar-thumb { background: rgba(251,191,36,0.25); border-radius: 9999px; }
        .chat-scroll::-webkit-scrollbar-thumb:hover { background: rgba(251,191,36,0.45); }
        @keyframes cha-shimmer { 0% { background-position: -200% 0; } 100% { background-position: 200% 0; } }
        .cha-shine { background: linear-gradient(110deg, transparent 30%, rgba(255,255,255,0.35) 50%, transparent 70%); background-size: 200% 100%; animation: cha-shimmer 2.6s infinite; }
        @media (prefers-reduced-motion: reduce) { .cha-shine { animation: none; } }
      `}</style>

      {/* Toasts */}
      {errorMessage && (!showTopUpModal || callOverlayVisible) && (
        <div role="alert" className="absolute top-0 inset-x-0 z-[90] bg-rose-600/95 backdrop-blur text-white text-xs font-bold py-2.5 px-4 flex items-center justify-between shadow-lg">
          <span className="min-w-0 pr-3 break-words">{errorMessage}</span>
          <button onClick={() => setErrorMessage("")} className="text-white/90 hover:text-white shrink-0" aria-label="Dismiss">✕</button>
        </div>
      )}
      {!errorMessage && successMessage && !callOverlayVisible && (
        <div role="status" className="absolute top-0 inset-x-0 z-[60] bg-emerald-600/95 backdrop-blur text-white text-xs font-bold py-2.5 px-4 flex items-center justify-between shadow-lg">
          <span className="truncate pr-3">{successMessage}</span>
          <button onClick={() => setSuccessMessage("")} className="text-white/90 hover:text-white shrink-0" aria-label="Dismiss">✕</button>
        </div>
      )}

      {/* Premium masthead */}
      <div className="h-14 shrink-0 flex items-center justify-between px-3 sm:px-4 border-b border-amber-500/10 bg-gradient-to-r from-amber-500/[0.07] via-transparent to-purple-500/[0.07]">
        <div className="flex items-center gap-2.5 min-w-0">
          <CoinIcon className="w-7 h-7 shrink-0" />
          <div className="min-w-0">
            <h1 className="truncate text-[13px] sm:text-sm font-black tracking-tight leading-none bg-gradient-to-r from-amber-200 via-amber-400 to-amber-200 bg-clip-text text-transparent">Academy Messenger</h1>
            <p className="text-[9px] text-zinc-500 font-semibold mt-0.5 hidden sm:block">Member-to-member · points-powered</p>
          </div>
        </div>
        <div className="flex items-center gap-2">
          {unlimitedChat ? (
            <span className="px-2.5 py-1 rounded-full text-[10px] font-black bg-emerald-400 text-zinc-950 whitespace-nowrap">∞ UNLIMITED</span>
          ) : (
            <span className="px-2.5 py-1 rounded-full text-[10px] font-black bg-amber-400 text-zinc-950 whitespace-nowrap">{balanceLabel} PTS</span>
          )}
          <button
            onClick={toggleMute}
            className="p-2 rounded-xl bg-white/5 hover:bg-white/10 border border-white/10 text-zinc-300 hover:text-white transition"
            title={muted ? "Unmute message chimes" : "Mute message chimes"}
            aria-label={muted ? "Unmute sounds" : "Mute sounds"}
          >
            {muted ? (
              <svg viewBox="0 0 24 24" fill="none" className="w-4 h-4" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M11 5 6 9H2v6h4l5 4V5Z"/><path d="m22 9-6 6M16 9l6 6"/></svg>
            ) : (
              <svg viewBox="0 0 24 24" fill="none" className="w-4 h-4" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M11 5 6 9H2v6h4l5 4V5Z"/><path d="M15.5 8.5a5 5 0 0 1 0 7M18.5 5.5a9.5 9.5 0 0 1 0 13"/></svg>
            )}
          </button>
        </div>
      </div>

      <div className="flex-1 flex flex-col md:flex-row min-h-0">
        {/* ── INBOX PANEL ─────────────────────────────────────────── */}
        <aside className={`w-full md:w-[330px] lg:w-[350px] flex-1 md:flex-none shrink-0 flex-col border-b md:border-b-0 md:border-r border-white/5 bg-[#0b0f17] min-h-0 ${showMobileInbox ? "flex" : "hidden md:flex"}`}>
          {/* Balance card */}
          <div className="p-3 sm:p-4 border-b border-white/5 bg-[radial-gradient(120%_150%_at_20%_0%,rgba(245,158,11,0.14),transparent_55%),radial-gradient(120%_150%_at_90%_110%,rgba(168,85,247,0.12),transparent_55%)]">
            <div className="rounded-2xl border border-amber-500/20 bg-zinc-950/60 backdrop-blur p-3 relative overflow-hidden">
              <div className="absolute inset-0 cha-shine pointer-events-none opacity-40" />
              <div className="relative flex items-center justify-between gap-3">
                <div className="flex items-center gap-2.5 min-w-0">
                  <CoinIcon className="w-9 h-9 shrink-0" />
                  <div className="min-w-0">
                    <p className="text-[9px] uppercase tracking-[0.14em] text-amber-500/90 font-black">Your Chat Balance</p>
                    {unlimitedChat ? (
                      <p className="text-lg font-black text-emerald-400 leading-tight">Unlimited<span className="text-[10px] text-emerald-500/80 font-bold align-top ml-1">PLAN</span></p>
                    ) : (
                      <p className="text-lg font-black text-amber-300 leading-tight" title={balance === null ? "Balance unavailable until confirmed by the server" : undefined}>{balanceLabel}<span className="text-[11px] text-amber-500/90 font-bold ml-1">PTS</span></p>
                    )}
                  </div>
                </div>
                {topupLoading && <span className="text-[9px] text-amber-400 font-bold animate-pulse">Please wait…</span>}
              </div>
              {unlimitedChat && <p className="relative text-[10px] text-emerald-300/90 font-semibold mt-2">Unlimited messaging and voice notes — included in your plan.</p>}
              {hasNegativeBalance && <p className="relative text-[10px] text-amber-200/90 font-semibold mt-2">Your recorded balance is negative. Contact support to review it before topping up.</p>}
              <div className="relative flex gap-2 mt-2.5">
                {!unlimitedChat && <button onClick={() => setShowTopUpModal(true)} className="flex-1 py-2 rounded-xl bg-gradient-to-r from-amber-400 to-amber-600 hover:from-amber-300 hover:to-amber-500 text-zinc-950 font-black text-[11px] tracking-wide transition shadow-lg shadow-amber-500/20">⚡ Top Up Points</button>}
                <button onClick={copyReferral} disabled={!user?.referralCode} className={`px-3 py-2 rounded-xl bg-white/5 hover:bg-white/10 border border-white/10 text-[11px] font-bold text-zinc-200 transition disabled:opacity-40 disabled:cursor-not-allowed ${unlimitedChat ? "flex-1" : ""}`} title={user?.referralCode ? "Copy your referral link" : "Your referral code is unavailable"}>
                  {copied ? "Copied ✓" : "Invite"}
                </button>
              </div>
            </div>
          </div>

          {/* Search + filters */}
          <div className="p-3 border-b border-white/5 space-y-2">
            <div className="relative">
              <svg viewBox="0 0 24 24" fill="none" className="w-4 h-4 absolute left-3 top-1/2 -translate-y-1/2 text-zinc-500" stroke="currentColor" strokeWidth="2" strokeLinecap="round"><circle cx="11" cy="11" r="7"/><path d="m21 21-4.3-4.3"/></svg>
              <input
                type="text"
                placeholder="Search students, teachers, admins…"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                className="w-full pl-9 pr-3 py-2.5 bg-zinc-900/80 border border-white/10 rounded-xl text-xs text-white placeholder-zinc-500 focus:outline-none focus:border-amber-500/60 focus:ring-1 focus:ring-amber-500/30 transition"
                aria-label="Search members"
              />
            </div>
            <div className="flex gap-1.5" role="group" aria-label="Filter by role">
              {[
                { id: "all", label: "All" },
                { id: "student", label: "Students" },
                { id: "teacher", label: "Teachers" },
                { id: "admin", label: "Admins" },
              ].map((t) => (
                <button
                  key={t.id}
                  type="button"
                  aria-pressed={roleFilter === t.id}
                  onClick={() => setRoleFilter(t.id)}
                  className={`flex-1 py-1.5 rounded-lg text-[10px] font-bold tracking-wide border transition ${roleFilter === t.id ? "bg-amber-500/15 border-amber-500/40 text-amber-300" : "bg-white/[0.03] border-white/5 text-zinc-500 hover:text-zinc-300"}`}
                >
                  {t.label}
                </button>
              ))}
            </div>
          </div>

          {/* Member list */}
          <div className="flex-1 overflow-y-auto chat-scroll p-2 space-y-1 min-h-0">
            {isSearching ? (
              <p role="status" className="p-6 text-center text-xs text-zinc-500">Searching members…</p>
            ) : sortedResults.length > 0 ? (
              sortedResults.map((peer) => {
                const pinned = !!pins[peer._id];
                const selected = sameId(activePeer?._id, peer._id);
                return (
                  <div
                    key={peer._id}
                    onClick={() => openPeer(peer)}
                    className={`group p-2.5 rounded-xl flex items-center gap-2.5 cursor-pointer transition border ${selected ? "bg-amber-500/10 border-amber-500/40 shadow-[inset_0_0_20px_rgba(245,158,11,0.06)]" : "border-transparent hover:bg-white/[0.04]"}`}
                  >
                    <Link to={`/dashboard/profile/${peer._id}`} onClick={(e) => e.stopPropagation()} title={`View ${peer.name || "member"}'s profile`} className="shrink-0">
                      {peer.photoURL ? (
                        <img src={peer.photoURL} alt={peer.name} className="w-10 h-10 rounded-full object-cover border border-cyan-500/30 hover:border-amber-400 transition" />
                      ) : (
                        <div className="w-10 h-10 rounded-full bg-gradient-to-br from-cyan-500/25 to-purple-500/25 border border-cyan-500/30 text-cyan-200 font-black flex items-center justify-center text-sm hover:border-amber-400 transition">
                          {peer.name?.[0]?.toUpperCase() || "U"}
                        </div>
                      )}
                    </Link>
                    <button
                      type="button"
                      onClick={(e) => { e.stopPropagation(); openPeer(peer); }}
                      aria-label={`Open conversation with ${peer.name}`}
                      aria-current={selected ? "true" : undefined}
                      className="flex-1 min-w-0 text-left"
                    >
                      <span className="block text-xs font-bold truncate text-zinc-100">{peer.name}</span>
                      <span className={`inline-flex mt-1 px-1.5 py-0.5 rounded-md border text-[9px] font-black uppercase tracking-wider ${roleTone(peer.role)}`}>{peer.role || "student"}</span>
                    </button>
                    <button
                      onClick={(e) => { e.stopPropagation(); togglePin(peer._id); }}
                      type="button"
                      className={`p-2 rounded-lg transition shrink-0 ${pinned ? "text-amber-400" : "text-zinc-500 hover:text-amber-300 hover:bg-white/5"}`}
                      title={pinned ? "Unpin" : preferencesAllowed ? "Pin to top" : "Pin for this session; enable preference cookies to remember"}
                      aria-pressed={pinned}
                      aria-label={pinned ? "Unpin conversation" : "Pin conversation to top"}
                    >
                      <svg viewBox="0 0 24 24" fill={pinned ? "currentColor" : "none"} className="w-4 h-4" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round"><path d="M12 17v5M9 3h6l-1.2 6.5 3.2 2.5v2H7v-2l3.2-2.5L9 3Z"/></svg>
                    </button>
                  </div>
                );
              })
            ) : (
              <div className="p-6 text-center">
                <div className="w-12 h-12 mx-auto rounded-2xl bg-amber-500/10 border border-amber-500/20 flex items-center justify-center mb-2">
                  <svg viewBox="0 0 24 24" fill="none" className="w-6 h-6 text-amber-500" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round"><circle cx="11" cy="11" r="7"/><path d="m21 21-4.3-4.3"/></svg>
                </div>
                <p className="text-xs font-bold text-zinc-300">{searchQuery ? `No members match “${searchQuery}”` : roleFilter !== "all" ? "No members in this category" : "Find your classmates & instructors"}</p>
                <p className="text-[10px] text-zinc-500 mt-1">Try a different name or role filter.</p>
              </div>
            )}
            {!isSearching && hasMoreMembers && <p className="p-3 text-center text-[10px] text-zinc-500">Showing the first 50 members. Search to find others.</p>}
          </div>
          {!preferencesAllowed && (muted || Object.keys(pins).length > 0) && (
            <p className="px-4 pb-3 text-[10px] text-zinc-500">Pins and mute last for this session. <button type="button" onClick={openCookieSettings} className="text-amber-400 underline">Cookie settings</button></p>
          )}
        </aside>

        {/* ── CONVERSATION ─────────────────────────────────────────── */}
        <main className={`flex-1 flex-col min-w-0 min-h-0 bg-[#070a10] ${showMobileInbox ? "hidden md:flex" : "flex"}`}>
          {activePeer ? (
            <>
              {/* Peer header */}
              <div className="h-16 shrink-0 border-b border-white/5 bg-[#0b0f17]/90 backdrop-blur px-3 sm:px-4 flex items-center justify-between gap-2">
                <div className="flex items-center gap-2 sm:gap-3 min-w-0">
                  <button type="button" onClick={showInbox} aria-label="Back to members" className="md:hidden p-2 rounded-xl text-zinc-300 hover:bg-white/10 transition shrink-0">
                    <svg viewBox="0 0 24 24" fill="none" className="w-5 h-5" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="m15 18-6-6 6-6"/></svg>
                  </button>
                  <Link to={`/dashboard/profile/${activePeer._id}`} title={`View ${activePeer.name || "member"}'s profile`} className="shrink-0">
                    <div className="w-10 h-10 rounded-full bg-gradient-to-br from-purple-500/25 to-amber-500/20 border border-purple-400/30 text-purple-200 font-black flex items-center justify-center text-sm hover:border-amber-400 transition overflow-hidden">
                      {activePeer.photoURL ? (
                        <img src={activePeer.photoURL} alt={activePeer.name} className="w-10 h-10 rounded-full object-cover" />
                      ) : (
                        activePeer.name?.[0]?.toUpperCase()
                      )}
                    </div>
                  </Link>
                  <div className="min-w-0">
                    <Link to={`/dashboard/profile/${activePeer._id}`} className="hover:text-amber-300 transition">
                      <h3 className="text-[13px] sm:text-sm font-bold text-white leading-tight truncate">{activePeer.name}</h3>
                    </Link>
                    <span className="block truncate whitespace-nowrap text-[9px] text-zinc-500 font-semibold uppercase tracking-wider">{activePeer.role || "Student"} · Academy member</span>
                  </div>
                </div>
                <div className="flex items-center gap-1 sm:gap-1.5 shrink-0">
                  <button type="button" onClick={() => startPeerCall("audio")} aria-label="Start voice call" title="Start a free voice call — both members must have Messenger open" className="p-2 sm:p-2.5 rounded-xl border border-cyan-500/25 bg-cyan-500/10 text-cyan-300 hover:bg-cyan-500/20 transition">
                    <svg viewBox="0 0 24 24" fill="none" className="w-4 h-4" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M22 16.9v3a2 2 0 0 1-2.2 2A19.8 19.8 0 0 1 3.1 5.2 2 2 0 0 1 5.1 3h3a2 2 0 0 1 2 1.7l.4 2.8a2 2 0 0 1-.6 1.7L8.6 10.5a16 16 0 0 0 4.9 4.9l1.3-1.3a2 2 0 0 1 1.7-.6l2.8.4a2 2 0 0 1 1.7 2Z"/></svg>
                  </button>
                  <button type="button" onClick={() => startPeerCall("video")} aria-label="Start video call" title="Start a free video call — both members must have Messenger open" className="p-2 sm:p-2.5 rounded-xl border border-amber-500/30 bg-amber-500/10 text-amber-300 hover:bg-amber-500/20 transition">
                    <svg viewBox="0 0 24 24" fill="none" className="w-4 h-4" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><rect x="3" y="7" width="13" height="10" rx="2"/><path d="m16 11 5-3v8l-5-3"/></svg>
                  </button>
                  <button
                    type="button"
                    onClick={toggleCameraCheck}
                    disabled={isCameraLoading}
                    className={`px-2 sm:px-3 py-2 rounded-xl border text-[10px] sm:text-[11px] font-bold flex items-center gap-1.5 transition whitespace-nowrap disabled:opacity-50 ${isCameraCheck ? "bg-rose-500/15 border-rose-500/50 text-rose-300" : "bg-white/5 hover:bg-white/10 border-white/10 text-zinc-300 hover:text-white"}`}
                    title="Free local camera check — nothing is transmitted or recorded."
                    aria-label={isCameraCheck ? "End camera check" : "Start camera check"}
                  >
                    {isCameraCheck ? (
                      <svg viewBox="0 0 24 24" fill="none" className="w-4 h-4" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><rect x="3" y="7" width="13" height="10" rx="2"/><path d="m16 11 5-3v8l-5-3"/><path d="M4 4l16 16"/></svg>
                    ) : (
                      <svg viewBox="0 0 24 24" fill="none" className="w-4 h-4" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><rect x="3" y="7" width="13" height="10" rx="2"/><path d="m16 11 5-3v8l-5-3"/></svg>
                    )}
                    <span className="hidden lg:inline">{isCameraCheck ? "End Check" : "Camera Check"}</span>
                  </button>
                </div>
              </div>

              {/* Camera check strip — free, local, honest */}
              {isCameraCheck && (
                <div className="shrink-0 border-b border-white/5 bg-zinc-950 px-3 py-2.5 flex items-center gap-3">
                  <div className="w-40 sm:w-52 h-24 sm:h-28 rounded-xl border border-cyan-500/25 overflow-hidden relative bg-black shrink-0">
                    <video ref={localVideoRef} autoPlay playsInline muted className="w-full h-full object-cover" />
                    <span className="absolute bottom-1 left-1 px-1.5 py-0.5 rounded bg-black/70 text-[8px] font-black text-cyan-400 tracking-wider">YOU · LOCAL ONLY</span>
                  </div>
                  <div className="min-w-0">
                    <p className="text-[10px] sm:text-[11px] font-bold text-cyan-300">Camera check — framing &amp; lighting</p>
                    <p className="text-[9px] text-zinc-500 mt-1 leading-snug">This free preview stays on your device. Use the voice or video button above to start a separate two-way call.</p>
                  </div>
                </div>
              )}

              {/* Messages */}
              <div
                ref={messagesContainerRef}
                onScroll={() => {
                  const container = messagesContainerRef.current;
                  if (!container) return;
                  const threshold = 80;
                  isAtBottomRef.current = container.scrollHeight - container.scrollTop - container.clientHeight < threshold;
                  if (isAtBottomRef.current) {
                    lastReadCountRef.current = messages.length;
                    setJumpToBottomVisible(false);
                  }
                }}
                className="flex-1 overflow-y-auto chat-scroll p-3 sm:p-4 space-y-2.5 min-h-0 bg-[radial-gradient(90%_60%_at_50%_0%,rgba(245,158,11,0.04),transparent_60%)]"
              >
                <div className="text-center"><span className="inline-block text-[9px] sm:text-[10px] text-zinc-500 font-semibold border border-white/5 bg-white/[0.03] rounded-full px-3 py-1">{dealCostLabel}</span></div>

                {historyLoading && <p role="status" className="text-center text-xs text-zinc-500 py-4">Loading conversation…</p>}
                {messageRows.map((row) => {
                  if (row.kind === "day") {
                    return (
                      <div key={row.key} className="flex items-center gap-3 py-1">
                        <div className="flex-1 h-px bg-white/5" />
                        <span className="text-[9px] font-black uppercase tracking-[0.18em] text-zinc-600">{row.label}</span>
                        <div className="flex-1 h-px bg-white/5" />
                      </div>
                    );
                  }
                  const m = row.m;
                  const isMe = sameId(senderIdOf(m), myId);
                  const isAudio = m.messageType === "audio";
                  const isEditable = m.messageType == null || m.messageType === "text";
                  const isEditing = editingMessage && sameId(editingMessage.id, m._id) && sameId(editingMessage.peerId, activePeer._id);
                  const editConflict = isEditing && (editingMessage.conflicted || editRevisionOf(m) !== editingMessage.revision);
                  return (
                    <div key={m._id || row.idx} data-message-id={m._id || undefined} className={`flex ${isMe ? "justify-end" : "justify-start"}`}>
                      <div className={`max-w-[86%] sm:max-w-md min-w-0 ${isMe ? "items-end" : "items-start"} flex flex-col`}>
                        {isEditing ? (
                          <form ref={editFormRef} onSubmit={saveEditedMessage} className="w-[min(72vw,20rem)] max-w-full rounded-2xl border border-amber-400/40 bg-zinc-900 p-3 shadow-lg">
                            <label htmlFor={`edit-${m._id}`} className="block text-[11px] font-bold text-amber-300 mb-2">Edit message</label>
                            <textarea
                              id={`edit-${m._id}`}
                              aria-label="Edit message text"
                              aria-describedby={`edit-help-${m._id}`}
                              autoFocus
                              rows={3}
                              maxLength={10000}
                              value={editingMessage.draft}
                              disabled={messageActionBusy}
                              onChange={(event) => {
                                const draft = event.target.value;
                                setEditingMessage((currentEdit) => currentEdit && sameId(currentEdit.id, m._id) ? { ...currentEdit, draft } : currentEdit);
                              }}
                              onKeyDown={(event) => {
                                if (event.key === "Escape" && !messageActionBusyRef.current) { event.preventDefault(); setEditingMessage(null); }
                              }}
                              className="w-full resize-y max-h-48 min-h-20 rounded-xl border border-white/15 bg-zinc-950 px-3 py-2 text-xs leading-relaxed text-white focus:outline-none focus:border-amber-400 disabled:opacity-60"
                            />
                            <p id={`edit-help-${m._id}`} className="mt-1 text-[10px] leading-snug text-zinc-400">Changes appear for both members. No extra points.</p>
                            {editConflict && <p role="alert" className="mt-2 text-[11px] text-amber-200">This message changed elsewhere. Copy your draft, cancel, then edit the latest version.</p>}
                            <div className="mt-2 flex justify-end gap-2">
                              <button type="button" disabled={messageActionBusy} onClick={() => setEditingMessage(null)} className="min-h-9 rounded-xl px-3 text-[11px] font-bold text-zinc-300 hover:bg-white/10 disabled:opacity-40">Cancel</button>
                              <button type="submit" disabled={messageActionBusy || editConflict || !editingMessage.draft.trim()} className="min-h-9 rounded-xl bg-amber-400 px-3 text-[11px] font-black text-zinc-950 hover:bg-amber-300 disabled:opacity-40">{messageActionBusy ? "Saving…" : "Save changes"}</button>
                            </div>
                          </form>
                        ) : (
                          <div className={`max-w-full px-3.5 py-2.5 rounded-2xl text-xs leading-relaxed shadow-sm ${isMe ? "bg-gradient-to-br from-amber-400 to-amber-600 text-zinc-950 font-medium rounded-br-md shadow-amber-500/10" : "bg-zinc-800/90 text-zinc-100 border border-white/5 rounded-bl-md"}`}>
                            {isAudio ? (
                              <div className="flex items-center gap-2.5 py-0.5 min-w-0">
                                <WaveformIcon bars={4} tone={isMe ? "text-amber-900" : "text-amber-400"} />
                                <audio src={m.content} controls preload="none" className="h-8 w-36 sm:w-52 max-w-full" aria-label="Voice note" />
                              </div>
                            ) : (
                              <span className="whitespace-pre-wrap break-words">{m.content}</span>
                            )}
                          </div>
                        )}
                        <div className={`flex items-center gap-1 px-1 ${isMe ? "justify-end" : ""}`}>
                          <span className="text-[10px] text-zinc-500 font-semibold whitespace-nowrap">{m.editedAt && <span>Edited · </span>}{fmtTime(m.createdAt)}</span>
                          {isMe && m._id && !isEditing && (
                            <>
                              {isEditable && <button type="button" onClick={() => startEditingMessage(m)} disabled={messageActionBusy || !!editingMessage} aria-label="Edit message" title="Edit this message" className="min-w-11 min-h-9 px-2 rounded-lg text-[10px] font-bold text-amber-300/80 hover:text-amber-200 hover:bg-white/10 focus-visible:outline-2 focus-visible:outline-amber-400 disabled:opacity-30">Edit</button>}
                              <button type="button" onClick={() => openDeleteMessage(m)} disabled={messageActionBusy || !!editingMessage} aria-label="Delete message" title="Delete this message" className="min-w-11 min-h-9 px-2 rounded-lg text-[10px] font-bold text-zinc-400 hover:text-rose-300 hover:bg-white/10 focus-visible:outline-2 focus-visible:outline-amber-400 disabled:opacity-30">Delete</button>
                            </>
                          )}
                        </div>
                      </div>
                    </div>
                  );
                })}
              </div>

              {orphanedEdit && (
                <div role="status" className="shrink-0 max-h-44 overflow-y-auto border-t border-amber-500/25 bg-zinc-900 px-3 py-2 text-xs">
                  <p className="font-bold text-amber-200">This message is no longer available. Copy your unsaved draft before closing.</p>
                  <textarea aria-label="Unsaved edit draft" readOnly value={editingMessage.draft} rows={2} className="mt-2 w-full resize-y rounded-lg border border-white/15 bg-zinc-950 p-2 text-xs text-white" />
                  <button type="button" onClick={() => setEditingMessage(null)} className="mt-1 min-h-9 rounded-lg px-3 text-[11px] font-bold text-amber-300 hover:bg-white/10">Close edit</button>
                </div>
              )}

              {/* Quick openers — first-message starters for a fresh thread */}
              {!historyLoading && messages.length === 0 && !editingMessage && (
                <div className="shrink-0 px-3 sm:px-4 pb-2 bg-[#0b0f17]">
                  <div className="flex flex-wrap gap-1.5">
                    {QUICK_OPENERS.map((opener) => (
                      <button
                        key={opener}
                        type="button"
                        onClick={() => { setInputMsg(opener); composerRef.current?.focus(); }}
                        className="text-[10px] text-amber-200/90 border border-amber-500/25 bg-amber-500/[0.06] hover:bg-amber-500/[0.12] hover:border-amber-400/50 rounded-full px-3 py-1.5 font-semibold transition"
                      >
                        “{opener}”
                      </button>
                    ))}
                  </div>
                </div>
              )}

              {/* Composer */}
              <form onSubmit={handleSendMessage} aria-busy={isSending || isPreparingRecording} className="shrink-0 border-t border-amber-500/10 bg-[#0b0f17] p-2.5 sm:p-3">
                {isRecording ? (
                  <div className="flex items-center gap-3 rounded-2xl border border-rose-500/40 bg-rose-500/[0.08] px-3 py-2.5">
                    <span className="relative flex w-3.5 h-3.5 shrink-0">
                      <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-rose-500 opacity-60" />
                      <span className="relative inline-flex rounded-full w-3.5 h-3.5 bg-rose-500" />
                    </span>
                    <div className="min-w-0 flex-1">
                      <p className="text-[11px] font-black text-rose-300 tracking-wide">REC · {fmtDuration(recordSeconds)} <span className="text-rose-400/70 font-bold">/ {fmtDuration(RECORD_CAP_SECONDS)}</span></p>
                      <p className="text-[9px] text-rose-400/70 font-semibold">Voice note auto-sends at the cap — or tap send.</p>
                    </div>
                    <button type="button" onClick={cancelRecording} className="p-2.5 rounded-xl bg-white/5 hover:bg-white/10 border border-white/10 text-zinc-400 hover:text-white transition" title="Discard recording" aria-label="Discard recording">
                      <svg viewBox="0 0 24 24" fill="none" className="w-4 h-4" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M3 6h18M8 6V4a1 1 0 0 1 1-1h6a1 1 0 0 1 1 1v2m3 0v14a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V6"/></svg>
                    </button>
                    <button type="button" onClick={stopRecordAndMaybeSend} className="px-4 py-2.5 rounded-xl bg-rose-600 hover:bg-rose-500 text-white font-black text-[11px] tracking-wide transition" aria-label="Send voice note">SEND ●</button>
                  </div>
                ) : (
                  <div className="flex items-end gap-2">
                    <button
                      type="button"
                      onClick={startRecordingAudio}
                      disabled={isSending || isPreparingRecording}
                      className="p-3 rounded-2xl bg-white/5 hover:bg-cyan-500/10 border border-white/10 hover:border-cyan-500/40 text-cyan-400 transition shrink-0 disabled:opacity-40"
                      title={`Record voice note · ${unlimitedChat ? "free" : `${AUDIO_COST} Pts`}`}
                      aria-label={isPreparingRecording ? "Preparing microphone" : "Record voice note"}
                    >
                      <svg viewBox="0 0 24 24" fill="none" className="w-5 h-5" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><rect x="9" y="2" width="6" height="12" rx="3"/><path d="M5 10a7 7 0 0 0 14 0M12 19v3"/></svg>
                    </button>
                    <div className="flex-1 min-w-0 relative">
                      <textarea
                        ref={composerRef}
                        rows={1}
                        maxLength={10000}
                        placeholder={unlimitedChat ? "Message — free, unlimited…" : `Message · ${TEXT_COST} Pt…`}
                        value={inputMsg}
                        onChange={(e) => setInputMsg(e.target.value)}
                        onKeyDown={handleComposerKeyDown}
                        className="w-full resize-none bg-zinc-900/80 border border-white/10 rounded-2xl pl-4 pr-12 py-3 text-xs leading-relaxed text-white placeholder-zinc-500 focus:outline-none focus:border-amber-500/60 focus:ring-1 focus:ring-amber-500/30 transition"
                        aria-label="Type a message"
                      />
                      {inputMsg.length > 600 && (
                        <span className="absolute right-3 bottom-2.5 text-[9px] font-bold text-zinc-500">{inputMsg.length}</span>
                      )}
                    </div>
                    <button
                      type="submit"
                      disabled={!inputMsg.trim() || isSending || isPreparingRecording}
                      className="p-3 rounded-2xl bg-gradient-to-br from-amber-400 to-amber-600 hover:from-amber-300 hover:to-amber-500 text-zinc-950 font-bold transition disabled:opacity-30 disabled:saturate-0 shrink-0 shadow-lg shadow-amber-500/20"
                      aria-label="Send message"
                    >
                      <svg viewBox="0 0 24 24" fill="currentColor" className="w-5 h-5"><path d="M3.4 20.4 21 12 3.4 3.6 3 10l11 2-11 2 .4 6.4Z"/></svg>
                    </button>
                  </div>
                )}
                <div className="flex items-center justify-between mt-1.5 px-1">
                  <span className="text-[8px] sm:text-[9px] text-zinc-600 font-semibold">{isSending ? "Sending…" : isPreparingRecording ? "Preparing microphone…" : <><span className="hidden sm:inline">Enter to send · Shift+Enter for new line · </span>{unlimitedChat ? "∞ free" : balance === null ? "balance unavailable" : `balance ${balance} Pts`}</>}</span>
                  <span className="text-[8px] sm:text-[9px] text-zinc-700 font-semibold">Members only · be respectful</span>
                </div>
              </form>

              {jumpToBottomVisible && (
                <button
                  onClick={() => { scrollToBottom(); setJumpToBottomVisible(false); }}
                  className="absolute bottom-28 right-4 sm:right-6 z-40 flex items-center gap-1.5 pl-2.5 pr-3 py-2 rounded-full bg-amber-400 hover:bg-amber-300 text-zinc-950 text-[10px] font-black shadow-xl shadow-amber-500/30 transition"
                  aria-label="Jump to latest messages"
                >
                  <svg viewBox="0 0 24 24" fill="currentColor" className="w-4 h-4"><path d="M7 10l5 5 5-5z"/></svg>
                  NEW MESSAGES
                </button>
              )}
            </>
          ) : (
            /* Empty conversation state — premium */
            <div className="flex-1 flex flex-col items-center justify-center p-6 sm:p-10 text-center bg-[radial-gradient(60%_50%_at_50%_40%,rgba(245,158,11,0.07),transparent_70%)]">
              <div className="w-20 h-20 sm:w-24 sm:h-24 rounded-3xl bg-gradient-to-br from-amber-400/20 via-amber-500/10 to-transparent border border-amber-500/30 flex items-center justify-center shadow-2xl shadow-amber-500/10">
                <CoinIcon className="w-11 h-11 sm:w-14 sm:h-14" />
              </div>
              <h3 className="text-base sm:text-lg font-black text-zinc-100 mt-5 tracking-tight">Academy Messenger</h3>
              <p className="text-[11px] sm:text-xs text-zinc-500 max-w-sm mt-1.5 leading-relaxed">Pick a member on the left to start talking. Voice notes, free calls, points and referrals — all inside the Academy.</p>
              <div className="flex flex-wrap justify-center gap-2 mt-5 max-w-md">
                {QUICK_OPENERS.map((opener) => (
                  <span key={opener} className="text-[10px] text-amber-200/80 border border-amber-500/25 bg-amber-500/[0.06] rounded-full px-3 py-1.5 font-semibold">“{opener.slice(0, 34)}{opener.length > 34 ? "…" : ""}”</span>
                ))}
              </div>
              <p className="text-[9px] text-zinc-600 font-semibold mt-6">Select a conversation first — openers unlock as soon as you pick someone.</p>
            </div>
          )}
        </main>
      </div>

      <ForumCallOverlay key={calling.call?.id || calling.incoming?.id || "idle"} calling={calling} onAccept={acceptIncomingCall} />

      {/* Confirm the scope before any irreversible deletion. */}
      {deleteTarget && !showTopUpModal && !callOverlayVisible && (
        <div className="absolute inset-0 z-50 bg-black/80 backdrop-blur-sm flex items-center justify-center p-3 sm:p-4" role="dialog" aria-modal="true" aria-labelledby="delete-message-title" aria-describedby="delete-message-help" aria-busy={messageActionBusy}>
          <div ref={deleteDialogRef} tabIndex={-1} className="w-full max-w-sm max-h-full overflow-y-auto rounded-3xl border border-amber-500/25 bg-[#0d111a] p-4 sm:p-5 shadow-2xl outline-none">
            <h3 id="delete-message-title" className="text-base font-black text-white">Delete {deleteTarget.isAudio ? "voice note" : "message"}?</h3>
            <p id="delete-message-help" className="mt-1.5 text-xs leading-relaxed text-zinc-400">Choose who should no longer see it. The original point charge stays the same.</p>
            {deleteError && <p role="alert" className="mt-3 rounded-xl border border-rose-500/40 bg-rose-500/10 p-2.5 text-xs text-rose-200">{deleteError}</p>}
            <div className="mt-4 space-y-2">
              <button type="button" disabled={messageActionBusy} onClick={() => deleteMessage("me")} aria-label="Delete for me" aria-describedby="delete-for-me-help" className="w-full min-h-12 rounded-xl border border-white/15 bg-white/5 px-3 py-2.5 text-left hover:bg-white/10 focus-visible:outline-2 focus-visible:outline-amber-400 disabled:opacity-50">
                <span className="block text-xs font-bold text-white">Delete for me</span>
                <span id="delete-for-me-help" className="block mt-0.5 text-[10px] leading-snug text-zinc-400">Only your view changes; the other member can still see it.</span>
              </button>
              <button type="button" disabled={messageActionBusy} onClick={() => deleteMessage("everyone")} aria-label="Delete for everyone" aria-describedby="delete-for-everyone-help" className="w-full min-h-12 rounded-xl border border-rose-500/35 bg-rose-500/10 px-3 py-2.5 text-left hover:bg-rose-500/20 focus-visible:outline-2 focus-visible:outline-rose-300 disabled:opacity-50">
                <span className="block text-xs font-bold text-rose-200">Delete for everyone</span>
                <span id="delete-for-everyone-help" className="block mt-0.5 text-[10px] leading-snug text-rose-200/70">Remove it from both Messenger views. They may already have seen or saved it.</span>
              </button>
            </div>
            {messageActionBusy && <p role="status" className="mt-2 text-[10px] font-semibold text-amber-300">Deleting…</p>}
            <div className="mt-3 flex justify-end">
              <button ref={deleteCancelRef} type="button" aria-label="Cancel deletion" disabled={messageActionBusy} onClick={() => setDeleteTarget(null)} className="min-h-10 rounded-xl px-4 text-xs font-bold text-zinc-300 hover:bg-white/10 focus-visible:outline-2 focus-visible:outline-amber-400 disabled:opacity-40">Cancel</button>
            </div>
          </div>
        </div>
      )}

      {/* ── TOP-UP MODAL ─────────────────────────────────────────── */}
      {showTopUpModal && !callOverlayVisible && (
        <div className="absolute inset-0 z-50 bg-black/80 backdrop-blur-sm flex items-center justify-center p-4" role="dialog" aria-modal="true" aria-label="Top up chat points">
          <div ref={topupDialogRef} className="max-w-md w-full bg-[#0d111a] border border-amber-500/25 rounded-3xl p-5 sm:p-6 shadow-2xl shadow-amber-500/10 relative max-h-full overflow-y-auto chat-scroll">
            <button ref={closeTopupRef} onClick={() => setShowTopUpModal(false)} className="absolute top-4 right-4 text-zinc-500 hover:text-white transition" aria-label="Close">
              <svg viewBox="0 0 24 24" fill="none" className="w-5 h-5" stroke="currentColor" strokeWidth="2" strokeLinecap="round"><path d="M6 6l12 12M18 6L6 18"/></svg>
            </button>
            <div className="text-center">
              <CoinIcon className="w-12 h-12 mx-auto" />
              <h3 className="text-lg font-black text-white mt-2 tracking-tight">Top Up Chat Points</h3>
              <p className="text-[10px] text-zinc-500 font-semibold mt-0.5">Checkout via Paystack</p>
            </div>
            {errorMessage && (
              <div role="alert" className="mt-4 rounded-xl border border-rose-500/40 bg-rose-500/10 text-rose-200 text-xs font-semibold p-3 flex items-start justify-between gap-3">
                <span className="min-w-0 break-words">{errorMessage}</span>
                <button type="button" onClick={() => setErrorMessage("")} aria-label="Dismiss error" className="text-rose-200 hover:text-white shrink-0">✕</button>
              </div>
            )}
            <div className="space-y-2.5 mt-5">
              {TOP_UP_TIERS.map((tier) => (
                <button
                  key={tier.id}
                  onClick={() => !topupLoading && handleTopup(tier.id)}
                  disabled={topupLoading}
                  className={`w-full text-left p-3.5 rounded-2xl bg-gradient-to-r ${tier.accent} border ${tier.ring} ${tier.id === "pro" ? "shadow-lg shadow-amber-500/20" : ""} flex items-center justify-between gap-3 transition hover:scale-[1.02] active:scale-[0.99] disabled:opacity-60 group`}
                >
                  <div className="min-w-0">
                    {tier.tag && <span className="inline-block text-[8px] font-black tracking-[0.18em] text-zinc-950 bg-white/85 rounded-full px-2 py-0.5 mb-1.5">{tier.tag}</span>}
                    <h4 className="text-[12px] font-black text-white drop-shadow">{tier.name}</h4>
                    <p className="text-[9px] text-white/85 font-semibold mt-0.5">{tier.points.toLocaleString()} points · {tier.perPoint}</p>
                    <p className="text-[8px] text-white/60 font-medium mt-1 leading-snug">{tier.perk}</p>
                  </div>
                  <span className="text-base font-black text-white drop-shadow shrink-0 group-hover:scale-110 transition-transform">{tier.price}</span>
                </button>
              ))}
            </div>
            <p className="text-[10px] text-zinc-400 text-center font-semibold mt-4">Texts cost {TEXT_COST} point · voice notes cost {AUDIO_COST} points · calls are free</p>
            {topupLoading && <p className="text-[10px] text-amber-400 font-bold text-center mt-3 animate-pulse">Connecting to Paystack gateway…</p>}
          </div>
        </div>
      )}
    </div>
  );
}
