// Small distinct Web Audio cues. Playback is best effort: browser autoplay,
// device/OS volume and the member's mute setting can all prevent sound.
import { canUse, onConsentChange } from "./cookieConsent";

const SOUND_ENABLED_KEY = "cha_sound_enabled";
let sessionSound = null;
const listeners = new Set();
const prefsAllowed = () => canUse("preferences");

export const isSoundEnabled = () => {
  if (sessionSound !== null) return sessionSound;
  try { return !prefsAllowed() || localStorage.getItem(SOUND_ENABLED_KEY) !== "off"; }
  catch { return true; }
};
export const setSoundEnabled = (enabled) => {
  sessionSound = !!enabled;
  try { if (prefsAllowed()) localStorage.setItem(SOUND_ENABLED_KEY, enabled ? "on" : "off"); }
  catch { /* sound selection still lasts for this tab */ }
  listeners.forEach((listener) => listener(sessionSound));
};
export const toggleSoundEnabled = () => {
  const next = !isSoundEnabled();
  setSoundEnabled(next);
  return next;
};
export const subscribeSoundEnabled = (listener) => {
  listeners.add(listener);
  return () => listeners.delete(listener);
};

if (typeof window !== "undefined") {
  window.addEventListener("storage", (event) => {
    if (event.key === SOUND_ENABLED_KEY && prefsAllowed()) {
      sessionSound = event.newValue !== "off";
      listeners.forEach((listener) => listener(sessionSound));
    }
  });
  onConsentChange((consent) => {
    try {
      if (consent?.preferences && sessionSound !== null) localStorage.setItem(SOUND_ENABLED_KEY, sessionSound ? "on" : "off");
      else if (!consent?.preferences) localStorage.removeItem(SOUND_ENABLED_KEY);
    } catch { /* storage unavailable */ }
  });
}

let audioCtx = null;
const getAudioContext = () => {
  if (typeof window === "undefined") return null;
  try {
    const Ctx = window.AudioContext || window.webkitAudioContext;
    if (!Ctx) return null;
    if (!audioCtx || audioCtx.state === "closed") audioCtx = new Ctx();
    return audioCtx;
  } catch { return null; }
};
// Invoke on a real click/key gesture, never automatically request permission.
export const unlockSound = () => {
  const ctx = getAudioContext();
  if (ctx?.state === "suspended") ctx.resume().catch(() => {});
};
const playChime = (tones) => {
  if (!isSoundEnabled()) return false;
  const ctx = getAudioContext();
  if (!ctx) return false;
  if (ctx.state === "suspended") { ctx.resume().catch(() => {}); return false; }
  const now = ctx.currentTime;
  try {
    tones.forEach(({ freq, start, duration, gain = 0.13, type = "sine" }) => {
      const osc = ctx.createOscillator(), vol = ctx.createGain();
      osc.type = type;
      osc.frequency.value = freq;
      const t = now + start;
      vol.gain.setValueAtTime(0.0001, t);
      vol.gain.exponentialRampToValueAtTime(gain, t + 0.02);
      vol.gain.exponentialRampToValueAtTime(0.0001, t + duration);
      osc.connect(vol); vol.connect(ctx.destination); osc.start(t); osc.stop(t + duration + 0.03);
    });
    return true;
  } catch { return false; }
};

export const playNotificationSound = () => playChime([
  { freq: 659.25, start: 0, duration: 0.18 }, { freq: 880, start: 0.14, duration: 0.34 },
]);
// Received message: descending soft double-blip.
export const playMessageSound = () => playChime([
  { freq: 523.25, start: 0, duration: 0.12 }, { freq: 392, start: 0.10, duration: 0.22 },
]);
// Delivered to recipient's app: rising, short double tick (not a read receipt).
export const playDeliverySound = () => playChime([
  { freq: 740, start: 0, duration: 0.09, gain: 0.10 }, { freq: 1046.5, start: 0.11, duration: 0.16, gain: 0.11 },
]);
// Audio and video invitations repeat distinct recognizable patterns while open.
export const playCallRing = (kind) => kind === "video" ? playChime([
  { freq: 783.99, start: 0, duration: 0.17 }, { freq: 987.77, start: 0.20, duration: 0.17 },
  { freq: 1174.66, start: 0.40, duration: 0.26 },
]) : playChime([
  { freq: 440, start: 0, duration: 0.30, gain: 0.11 }, { freq: 480, start: 0, duration: 0.30, gain: 0.11 },
  { freq: 440, start: 0.43, duration: 0.30, gain: 0.11 }, { freq: 480, start: 0.43, duration: 0.30, gain: 0.11 },
]);

export const showBrowserNotification = (title, body, tag) => {
  try {
    if (typeof window === "undefined" || document.visibilityState === "visible" || !("Notification" in window)) return;
    if (Notification.permission === "granted") new Notification(title, { body, icon: "/logo.png", ...(tag ? { tag } : {}) });
  } catch { /* unavailable or unsupported on this browser */ }
};
export const requestNotificationPermission = async () => {
  try {
    if (typeof window !== "undefined" && "Notification" in window && Notification.permission === "default") return await Notification.requestPermission();
    return typeof Notification !== "undefined" ? Notification.permission : "unsupported";
  } catch { return "unsupported"; }
};
