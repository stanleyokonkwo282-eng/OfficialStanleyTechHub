import { useEffect, useMemo, useRef, useState } from "react";
import { useLocation, useNavigate } from "react-router";
import {
  ArrowLeft,
  ArrowRight,
  BookOpen,
  ExternalLink,
  GraduationCap,
  Minimize2,
  Pause,
  Play,
  Sparkles,
  Volume2,
  VolumeX,
  X,
} from "lucide-react";
import useAuth from "../../hooks/useAuth";
import { canUse, onConsentChange, openCookieSettings } from "../../utils/cookieConsent";
import {
  ACTIVE_TOUR_SESSION_KEY,
  buildGuideSteps,
  canPlayGuideNarration,
  getGreetingKind,
  getOnboardingStorageKey,
  GUIDE_AUDIO,
  GUIDE_MUTE_STORAGE_KEY,
  shouldAutoPlayGuideNarration,
} from "../../data/onboardingGuide";
import "./GuidedOnboarding.css";

const DEFER_AUTO_GREETING = [
  /^\/(?:login|signup|verify-email|reset-password)(?:\/|$)/,
  /^\/payment(?:\/|$)/,
  /^\/become-teacher(?:\/|$)/,
  /^\/courses\/[^/]+(?:\/|$)/,
  /^\/dashboard\/teacher\/(?:subscription|payout)(?:\/|$)/,
  /^\/dashboard\/(?:learn|learn-pdf|handbook|exam|teacher\/subscription\/verify)(?:\/|$)/,
];

const HIDE_GUIDE_ON = [
  /^\/payment(?:\/|$)/,
  /^\/verify-email(?:\/|$)/,
  /^\/reset-password(?:\/|$)/,
  /^\/dashboard\/(?:learn|learn-pdf|handbook|exam|teacher\/subscription\/verify)(?:\/|$)/,
];

function firstNameOf(user, firebaseUser) {
  const fullName = String(
    user?.displayName || user?.name || firebaseUser?.displayName || ""
  ).trim();
  return fullName.split(/\s+/)[0] || "friend";
}

function readLastVisit(storage, key) {
  try {
    const value = storage?.getItem(key);
    if (!value) return null;
    try {
      const parsed = JSON.parse(value);
      return parsed?.lastSeenAt ?? null;
    } catch {
      return value;
    }
  } catch {
    return null;
  }
}

function writeLastVisit(storage, key, lastSeenAt) {
  try {
    storage?.setItem(key, JSON.stringify({ lastSeenAt }));
  } catch {
    /* Storage is optional; the guide still works for this visit. */
  }
}

function clearSavedVisits() {
  try {
    const keys = [];
    for (let index = 0; index < window.localStorage.length; index += 1) {
      const key = window.localStorage.key(index);
      if (key?.startsWith("chub_onboarding_visit_v1:")) keys.push(key);
    }
    keys.forEach((key) => window.localStorage.removeItem(key));
    window.localStorage.removeItem(GUIDE_MUTE_STORAGE_KEY);
  } catch {
    /* Storage may be blocked or unavailable. */
  }
}

function readActiveTour(identity) {
  if (!canUse("preferences")) return null;
  try {
    const raw = window.sessionStorage.getItem(ACTIVE_TOUR_SESSION_KEY);
    if (!raw) return null;
    const saved = JSON.parse(raw);
    return saved?.identity === identity ? saved : null;
  } catch {
    return null;
  }
}

function writeActiveTour(track, stepIndex, identity) {
  if (!canUse("preferences")) return;
  try {
    window.sessionStorage.setItem(
      ACTIVE_TOUR_SESSION_KEY,
      JSON.stringify({ track, stepIndex, identity })
    );
  } catch {
    /* A blocked session store should not interrupt the guide. */
  }
}

function clearActiveTour() {
  try {
    window.sessionStorage.removeItem(ACTIVE_TOUR_SESSION_KEY);
  } catch {
    /* The tour still ends in memory if storage is unavailable. */
  }
}

function readMutePreference() {
  try {
    return canUse("preferences") && window.localStorage.getItem(GUIDE_MUTE_STORAGE_KEY) === "true";
  } catch {
    return false;
  }
}

function formatTime(seconds) {
  if (!Number.isFinite(seconds) || seconds < 0) return "0:00";
  const minutes = Math.floor(seconds / 60);
  const remainingSeconds = Math.floor(seconds % 60).toString().padStart(2, "0");
  return `${minutes}:${remainingSeconds}`;
}

export default function GuidedOnboarding() {
  const { user, firebaseUser, isUserLoading } = useAuth();
  const location = useLocation();
  const navigate = useNavigate();
  const audioRef = useRef(null);
  const processedIdentities = useRef(new Set());
  const lastNamedIdentity = useRef(null);
  const restoreAttempted = useRef(false);
  const wasGuideHidden = useRef(false);
  const tourActiveRef = useRef(false);
  const autoNarrationRef = useRef(false);

  const [isOpen, setIsOpen] = useState(false);
  const [mode, setMode] = useState("welcome");
  const [track, setTrack] = useState(null);
  const [stepIndex, setStepIndex] = useState(0);
  const [greetingKind, setGreetingKind] = useState(null);
  const [signedInWelcome, setSignedInWelcome] = useState("");
  const [autoNarration, setAutoNarration] = useState(false);
  const [isPlaying, setIsPlaying] = useState(false);
  const [audioError, setAudioError] = useState("");
  const [audioDuration, setAudioDuration] = useState(0);
  const [audioTime, setAudioTime] = useState(0);
  const [isNarrationMuted, setIsNarrationMuted] = useState(readMutePreference);
  const [preferencesAllowed, setPreferencesAllowed] = useState(() => canUse("preferences"));

  const steps = useMemo(
    () => (track ? buildGuideSteps(track, user) : []),
    [track, user]
  );
  const activeStep = steps[stepIndex] || null;
  const audioId = mode === "tour" ? activeStep?.audio : "welcome";
  const audioSrc = GUIDE_AUDIO[audioId] || GUIDE_AUDIO.welcome;
  const firstName = firstNameOf(user, firebaseUser);
  const identity = firebaseUser?.uid || user?.uid || "guest";
  const hideGuide = HIDE_GUIDE_ON.some((pattern) => pattern.test(location.pathname));

  useEffect(() => {
    if (isUserLoading || restoreAttempted.current) return;
    restoreAttempted.current = true;
    const savedTour = readActiveTour(identity);
    if (!savedTour || !["student", "teacher"].includes(savedTour.track)) return;
    const savedSteps = buildGuideSteps(savedTour.track, user);
    let savedIndex = Number(savedTour.stepIndex);
    if (!Number.isInteger(savedIndex) || savedIndex < 0 || savedIndex >= savedSteps.length) return;

    // A verified teacher payment returns to the subscription page; resume at
    // the dashboard step rather than asking the teacher to choose a plan again.
    if (
      savedTour.track === "teacher" && savedIndex === 3 && user?.role === "teacher" &&
      location.pathname === "/dashboard/teacher/subscription"
    ) {
      savedIndex = 4;
    }

    tourActiveRef.current = true;
    autoNarrationRef.current = false;
    setAutoNarration(false);
    setTrack(savedTour.track);
    setStepIndex(savedIndex);
    setMode("tour");
    setIsOpen(!hideGuide);
  }, [isUserLoading, identity, user, location.pathname, hideGuide]);

  useEffect(() => {
    if (!track || !tourActiveRef.current) return;
    writeActiveTour(track, stepIndex, identity);
  }, [track, stepIndex, identity, preferencesAllowed]);

  useEffect(() => {
    if (isUserLoading || hideGuide) return;
    const deferPanel = DEFER_AUTO_GREETING.some((pattern) => pattern.test(location.pathname));

    const visitIdentity = firebaseUser?.uid || user?.uid || "guest";
    if (processedIdentities.current.has(visitIdentity)) return;
    processedIdentities.current.add(visitIdentity);

    let storage = null;
    try {
      if (canUse("preferences")) storage = window.localStorage;
    } catch {
      storage = null;
    }

    const storageKey = getOnboardingStorageKey(visitIdentity);
    const lastSeenAt = readLastVisit(storage, storageKey);
    const now = Date.now();
    const nextGreeting = getGreetingKind(lastSeenAt, now);
    writeLastVisit(storage, storageKey, now);

    // A visitor who has already started a tour should not be interrupted by
    // a second greeting when signup changes the anonymous identity to a user.
    if (tourActiveRef.current) return;
    if (!nextGreeting) {
      setGreetingKind(null);
      return;
    }

    setGreetingKind(nextGreeting);
    setTrack(null);
    setStepIndex(0);
    setMode("welcome");
    setIsOpen(!deferPanel);
  }, [isUserLoading, firebaseUser?.uid, user?.uid, location.pathname, hideGuide]);

  useEffect(() => {
    if (!user) return;
    const accountIdentity = firebaseUser?.uid || user?.uid;
    if (!accountIdentity || lastNamedIdentity.current === accountIdentity) return;
    lastNamedIdentity.current = accountIdentity;
    if (tourActiveRef.current) {
      setSignedInWelcome(`Welcome, ${firstName}! Your account is ready — let’s keep exploring.`);
    }
  }, [user, firebaseUser?.uid, firstName]);

  useEffect(() => {
    const unsubscribe = onConsentChange(() => setPreferencesAllowed(canUse("preferences")));
    return unsubscribe;
  }, []);

  useEffect(() => {
    if (preferencesAllowed) return;
    clearActiveTour();
    clearSavedVisits();
  }, [preferencesAllowed]);

  useEffect(() => {
    if (!preferencesAllowed) return;
    try {
      window.localStorage.setItem(GUIDE_MUTE_STORAGE_KEY, isNarrationMuted ? "true" : "false");
    } catch {
      /* The mute choice still applies for the current visit. */
    }
  }, [isNarrationMuted, preferencesAllowed]);

  useEffect(() => {
    const wasHidden = wasGuideHidden.current;
    wasGuideHidden.current = hideGuide;
    if (hideGuide) {
      autoNarrationRef.current = false;
      setAutoNarration(false);
      audioRef.current?.pause();
      setIsPlaying(false);
      setIsOpen(false);
      return;
    }

    if (!wasHidden || !restoreAttempted.current || !track) return;
    let resumeAt = stepIndex;
    if (
      track === "teacher" && stepIndex === 3 && user?.role === "teacher" &&
      location.pathname === "/dashboard/teacher/subscription"
    ) {
      resumeAt = 4;
    } else if (
      track === "student" && stepIndex === 3 && user?.role === "student" &&
      location.pathname.startsWith("/dashboard/courses")
    ) {
      resumeAt = 4;
    }
    if (resumeAt !== stepIndex) setStepIndex(resumeAt);
    setIsOpen(true);
  }, [hideGuide, track, stepIndex, user?.role, location.pathname]);

  useEffect(() => {
    if (!isOpen) return undefined;
    const onKeyDown = (event) => {
      if (event.key === "Escape") {
        autoNarrationRef.current = false;
        setAutoNarration(false);
        audioRef.current?.pause();
        setIsOpen(false);
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [isOpen]);

  useEffect(() => {
    const audio = audioRef.current;
    if (!audio) return undefined;

    let current = true;
    audio.pause();
    try {
      audio.currentTime = 0;
    } catch {
      /* The source may not be loaded yet. */
    }
    setIsPlaying(false);
    setAudioTime(0);
    setAudioDuration(0);
    setAudioError("");

    if (shouldAutoPlayGuideNarration({
      isOpen,
      mode,
      autoNarration: autoNarrationRef.current,
      isMuted: isNarrationMuted,
    })) {
      const playPromise = audio.play();
      if (playPromise?.then) {
        playPromise
          .then(() => {
            if (current) setIsPlaying(true);
          })
          .catch(() => {
            if (!current) return;
            autoNarrationRef.current = false;
            setAutoNarration(false);
            setAudioError("Your browser blocked automatic playback. Tap Play narration to listen.");
          });
      }
    }

    return () => {
      current = false;
      audio.pause();
    };
  }, [audioSrc, isOpen, mode, stepIndex, isNarrationMuted]);

  const setNarrationMode = (enabled) => {
    autoNarrationRef.current = enabled;
    setAutoNarration(enabled);
  };

  const toggleNarrationMute = () => {
    const nextMuted = !isNarrationMuted;
    setIsNarrationMuted(nextMuted);
    if (nextMuted) {
      autoNarrationRef.current = false;
      setAutoNarration(false);
      audioRef.current?.pause();
      setIsPlaying(false);
    }
  };

  const closeGuide = () => {
    setNarrationMode(false);
    audioRef.current?.pause();
    setIsOpen(false);
  };

  const openGuide = () => {
    setIsOpen(true);
    if (!track) setMode("welcome");
  };

  const startTour = (selectedTrack) => {
    tourActiveRef.current = true;
    setTrack(selectedTrack);
    setStepIndex(0);
    setMode("tour");
    setGreetingKind(null);
    setSignedInWelcome("");
    setAudioError("");
    setNarrationMode(!isNarrationMuted);
    setIsOpen(true);
  };

  const endTour = () => {
    tourActiveRef.current = false;
    clearActiveTour();
    setNarrationMode(false);
    audioRef.current?.pause();
    setIsPlaying(false);
    setSignedInWelcome("");
    setTrack(null);
    setStepIndex(0);
    setMode("welcome");
    setIsOpen(false);
  };

  const goToStep = (nextIndex) => {
    if (!track || nextIndex < 0 || nextIndex >= steps.length) return;
    const nextStep = steps[nextIndex];
    setStepIndex(nextIndex);
    setIsOpen(true);
    setAudioError("");
    if (nextStep?.path && nextStep.path !== location.pathname) navigate(nextStep.path);
  };

  const playNarration = () => {
    const audio = audioRef.current;
    if (!audio || !canPlayGuideNarration(isNarrationMuted)) return;
    setNarrationMode(true);
    setAudioError("");
    if (audio.ended) audio.currentTime = 0;
    const playPromise = audio.play();
    if (playPromise?.catch) {
      playPromise.catch((error) => {
        if (error?.name === "AbortError") return;
        setIsPlaying(false);
        setAudioError("Narration could not start. Check your sound settings and try again.");
      });
    }
  };

  const pauseNarration = () => {
    setNarrationMode(false);
    audioRef.current?.pause();
  };

  const greetingHeading = user
    ? greetingKind === "returning"
      ? `Welcome back, ${firstName}!`
      : `Welcome, ${firstName}!`
    : greetingKind === "returning"
      ? "Welcome back to the Hub!"
      : "Welcome to Creators Hub Academy!";
  const compactGreeting = user
    ? `${greetingKind === "returning" ? "Welcome back" : "Welcome"}, ${firstName}!`
    : greetingKind === "returning" ? "Welcome back!" : "Welcome!";
  const launcherTitle = isOpen ? "Hide guide" : track ? "Resume tour" : greetingKind ? compactGreeting : "Need a guide?";
  const launcherSubtitle = isOpen ? "I’ll be right here" : greetingKind ? "Choose your tour path" : "Take a quick tour";

  if (hideGuide) return null;

  const progressPercent = activeStep ? Math.round(((stepIndex + 1) / steps.length) * 100) : 0;
  const safeDuration = Number.isFinite(audioDuration) ? audioDuration : 0;
  const audioProgress = safeDuration > 0 ? Math.min(100, (audioTime / safeDuration) * 100) : 0;

  return (
    <div className="chub-guide-widget">
      {isOpen && (
        <aside
          className="chub-guide-panel"
          role="dialog"
          aria-modal="false"
          aria-labelledby="chub-guide-title"
          aria-live="polite"
        >
          <div className="chub-guide-header">
            <div className="chub-guide-brand">
              <span className="chub-guide-avatar-wrap">
                <img src="/onboarding/guide-mouse.png" alt="" className="chub-guide-avatar" />
              </span>
              <span>
                <span className="chub-guide-eyebrow">Creators Hub Academy</span>
                <span className="chub-guide-name">Your Hub Guide</span>
              </span>
            </div>
            <div className="chub-guide-header-actions">
              {mode === "tour" && (
                <span className="chub-guide-track-label">
                  {track === "teacher" ? "TEACHER PATH" : "LEARNER PATH"}
                </span>
              )}
              <button
                type="button"
                onClick={toggleNarrationMute}
                className={`chub-guide-icon-button ${isNarrationMuted ? "chub-guide-muted-button" : ""}`}
                aria-label={isNarrationMuted ? "Unmute guide narration" : "Mute guide narration"}
                aria-pressed={isNarrationMuted}
                title={isNarrationMuted ? "Unmute narration" : "Mute narration"}
              >
                {isNarrationMuted ? <VolumeX className="h-4 w-4" /> : <Volume2 className="h-4 w-4" />}
              </button>
              <button type="button" onClick={closeGuide} className="chub-guide-icon-button" aria-label="Minimize guide" title="Minimize guide">
                <Minimize2 className="h-4 w-4" />
              </button>
              <button type="button" onClick={closeGuide} className="chub-guide-icon-button" aria-label="Close guide" title="Close guide">
                <X className="h-4 w-4" />
              </button>
            </div>
          </div>

          {mode === "welcome" || !activeStep ? (
            <div className="chub-guide-content">
              <p className="chub-guide-kicker"><Sparkles className="h-3.5 w-3.5" /> YOUR NEXT STEP STARTS HERE</p>
              <h2 id="chub-guide-title" className="chub-guide-title">{greetingHeading}</h2>
              <p className="chub-guide-copy">
                {user
                  ? greetingKind === "returning"
                    ? "Good to see you again. Choose a path and I’ll guide you around the Academy."
                    : "I’m your little guide around the Academy. Pick a path and I’ll show you where to go next."
                  : "I’m your little guide around the Academy. Choose a path and I’ll show you where to start, how payments work, and what to do next."}
              </p>
              <div className="chub-guide-choice-grid">
                <button type="button" onClick={() => startTour("student")} className="chub-guide-choice">
                  <BookOpen className="h-4 w-4" />
                  <span><strong>I'm here to learn</strong><small>Courses, enrollment & learning</small></span>
                  <ArrowRight className="h-4 w-4 chub-guide-choice-arrow" />
                </button>
                <button type="button" onClick={() => startTour("teacher")} className="chub-guide-choice">
                  <GraduationCap className="h-4 w-4" />
                  <span><strong>I'm here to teach</strong><small>Teacher setup, courses & storefront</small></span>
                  <ArrowRight className="h-4 w-4 chub-guide-choice-arrow" />
                </button>
              </div>
              <div className="chub-guide-audio-row">
                <button
                  type="button"
                  onClick={isPlaying ? pauseNarration : playNarration}
                  disabled={isNarrationMuted}
                  className="chub-guide-audio-button"
                  aria-label={isNarrationMuted ? "Guide narration is muted" : isPlaying ? "Pause welcome narration" : "Play welcome narration"}
                >
                  {isNarrationMuted ? <VolumeX className="h-4 w-4" /> : isPlaying ? <Pause className="h-4 w-4" /> : <Volume2 className="h-4 w-4" />}
                  {isNarrationMuted ? "Narration muted" : isPlaying ? "Pause welcome" : "Hear the welcome"}
                </button>
                {audioError && <span className="chub-guide-audio-error" role="status">{audioError}</span>}
              </div>
              {!preferencesAllowed && (
                <p className="chub-guide-storage-note">
                  I won’t save your visit time or mute choice unless Preferences are enabled. You can still mute me for this visit. Turn them on in{" "}
                  <button type="button" onClick={openCookieSettings}>Cookie settings</button> if you’d like those choices remembered.
                </p>
              )}
              <p className="chub-guide-small-note">No pressure—minimize me any time, or use the guide button to come back.</p>
            </div>
          ) : (
            <div className="chub-guide-content">
              {signedInWelcome && <p className="chub-guide-personalized" role="status">{signedInWelcome}</p>}
              <div className="chub-guide-progress-top">
                <span>STEP {String(stepIndex + 1).padStart(2, "0")} OF {String(steps.length).padStart(2, "0")}</span>
                <span>{track === "teacher" ? "TEACHER JOURNEY" : "STUDENT JOURNEY"}</span>
              </div>
              <div className="chub-guide-progress-track" aria-hidden="true">
                <span style={{ width: `${progressPercent}%` }} />
              </div>
              <h2 id="chub-guide-title" className="chub-guide-title">{activeStep.title}</h2>
              <p className="chub-guide-copy">{activeStep.body}</p>
              {activeStep.tip && (
                <div className="chub-guide-tip">
                  <span className="chub-guide-tip-mark">TIP</span>
                  <p>{activeStep.tip}</p>
                </div>
              )}

              <div className="chub-guide-narration">
                <div className="chub-guide-narration-head">
                  <button
                    type="button"
                    onClick={isPlaying ? pauseNarration : playNarration}
                    disabled={isNarrationMuted}
                    className="chub-guide-audio-button"
                    aria-label={isNarrationMuted ? "Guide narration is muted" : isPlaying ? "Pause narration" : audioTime >= safeDuration && safeDuration > 0 ? "Replay narration" : "Play narration"}
                  >
                    {isNarrationMuted ? <VolumeX className="h-4 w-4" /> : isPlaying ? <Pause className="h-4 w-4" /> : <Play className="h-4 w-4 fill-current" />}
                    {isNarrationMuted ? "Narration muted" : isPlaying ? "Pause narration" : audioTime >= safeDuration && safeDuration > 0 ? "Replay voice" : "Listen to this step"}
                  </button>
                  <span className="chub-guide-auto-state">{isNarrationMuted ? "MUTED" : autoNarration ? "AUTO ON" : "ON DEMAND"}</span>
                </div>
                <div
                  className="chub-guide-audio-progress"
                  role="progressbar"
                  aria-label="Narration progress"
                  aria-valuemin={0}
                  aria-valuemax={safeDuration || 100}
                  aria-valuenow={safeDuration ? Math.min(audioTime, safeDuration) : 0}
                >
                  <span style={{ width: `${audioProgress}%` }} />
                </div>
                <div className="chub-guide-time-row">
                  <span>{formatTime(audioTime)}</span>
                  <span>{safeDuration ? formatTime(safeDuration) : "Voice narration"}</span>
                </div>
                {audioError && <p className="chub-guide-audio-error" role="status">{audioError}</p>}
              </div>
              {!preferencesAllowed && (
                <p className="chub-guide-storage-note">
                  Without Preferences, your mute choice isn’t saved and the tour won’t resume after a payment redirect. Open{" "}
                  <button type="button" onClick={openCookieSettings}>Cookie settings</button> if you want those choices remembered.
                </p>
              )}

              {activeStep.path && activeStep.path !== location.pathname && (
                <button type="button" onClick={() => navigate(activeStep.path)} className="chub-guide-open-page">
                  <ExternalLink className="h-4 w-4" /> {activeStep.pathLabel}
                </button>
              )}

              <div className="chub-guide-footer">
                <button type="button" onClick={endTour} className="chub-guide-end-button">End tour</button>
                <div className="chub-guide-step-actions">
                  <button type="button" onClick={() => goToStep(stepIndex - 1)} disabled={stepIndex === 0} className="chub-guide-back-button" aria-label="Previous tour step">
                    <ArrowLeft className="h-4 w-4" /> <span>Back</span>
                  </button>
                  {stepIndex === steps.length - 1 ? (
                    <button type="button" onClick={endTour} className="chub-guide-next-button">
                      Finish tour <Sparkles className="h-4 w-4" />
                    </button>
                  ) : (
                    <button type="button" onClick={() => goToStep(stepIndex + 1)} className="chub-guide-next-button">
                      Next <ArrowRight className="h-4 w-4" />
                    </button>
                  )}
                </div>
              </div>
            </div>
          )}
        </aside>
      )}

      <button type="button" onClick={isOpen ? closeGuide : openGuide} className="chub-guide-launcher" aria-label={isOpen ? "Minimize Hub Guide" : track ? "Resume Hub Guide tour" : "Open Hub Guide"} aria-expanded={isOpen}>
        <span className="chub-guide-launcher-image-wrap">
          <img src="/onboarding/guide-mouse.png" alt="" className="chub-guide-launcher-image" />
        </span>
        <span className="chub-guide-launcher-label">
          <strong>{launcherTitle}</strong>
          <small>{launcherSubtitle}</small>
        </span>
        {!isOpen && <span className="chub-guide-launcher-sparkle" aria-hidden="true"><Sparkles className="h-3.5 w-3.5" /></span>}
      </button>

      <audio
        ref={audioRef}
        src={audioSrc}
        preload="none"
        aria-label="Hub Guide narration"
        onPlay={(event) => {
          if (!canPlayGuideNarration(isNarrationMuted)) {
            event.currentTarget.pause();
            return;
          }
          setIsPlaying(true);
        }}
        onPause={() => setIsPlaying(false)}
        onTimeUpdate={(event) => setAudioTime(event.currentTarget.currentTime || 0)}
        onLoadedMetadata={(event) => setAudioDuration(event.currentTarget.duration || 0)}
        onEnded={() => setIsPlaying(false)}
        onError={() => {
          setIsPlaying(false);
          setAudioError("Narration could not load. You can still read the step, or try again in a moment.");
        }}
      />
    </div>
  );
}
