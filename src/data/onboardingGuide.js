export const GUIDE_AUDIO = Object.freeze({
  welcome: "/onboarding/welcome.mp3",
  account: "/onboarding/account.mp3",
  studentBrowse: "/onboarding/student-browse.mp3",
  studentEnroll: "/onboarding/student-enroll.mp3",
  studentDashboard: "/onboarding/student-dashboard.mp3",
  teacherApply: "/onboarding/teacher-apply.mp3",
  teacherPlan: "/onboarding/teacher-plan.mp3",
  teacherDashboard: "/onboarding/teacher-dashboard.mp3",
  teacherCourse: "/onboarding/teacher-course.mp3",
  teacherShare: "/onboarding/teacher-share.mp3",
});

export const ONBOARDING_DAY_MS = 24 * 60 * 60 * 1000;
export const ONBOARDING_STORAGE_PREFIX = "chub_onboarding_visit_v1";
export const ACTIVE_TOUR_SESSION_KEY = "chub_onboarding_active_v1";
export const GUIDE_MUTE_STORAGE_KEY = "chub_onboarding_muted_v1";

export function canPlayGuideNarration(isMuted) {
  return isMuted !== true;
}

export function shouldAutoPlayGuideNarration({ isOpen, mode, autoNarration, isMuted }) {
  return canPlayGuideNarration(isMuted) && isOpen && mode === "tour" && autoNarration;
}

export function getGreetingKind(lastSeenAt, now = Date.now()) {
  if (lastSeenAt === null || lastSeenAt === undefined || lastSeenAt === "") return "first";
  const lastSeen = Number(lastSeenAt);
  if (!Number.isFinite(lastSeen) || lastSeen <= 0) return "first";
  return now - lastSeen >= ONBOARDING_DAY_MS ? "returning" : null;
}

export function getOnboardingStorageKey(identity = "guest") {
  const safeIdentity = String(identity || "guest").trim() || "guest";
  return `${ONBOARDING_STORAGE_PREFIX}:${encodeURIComponent(safeIdentity)}`;
}

export function buildGuideSteps(track, user = null) {
  const signedIn = Boolean(user);
  const isTeacher = user?.role === "teacher";

  const sharedWelcome = {
    id: "welcome",
    title: "Welcome to the Hub",
    body: "Pick the learner or teacher route that fits you. Your guide stays nearby while you explore; pause, minimize, or close the tour whenever you like.",
    tip: "You can replay the voice narration on any step.",
    audio: "welcome",
    path: null,
    pathLabel: "",
  };

  const accountStep = {
    id: "account",
    title: signedIn ? "Your account is ready" : "Create or access your account",
    body: signedIn
      ? "You’re already signed in. Use Dashboard → My Profile to review your account details."
      : "Choose Sign Up and enter your name, a working email address (a Gmail address is fine), and a password of at least six characters. Verify your email before accessing your Academy account. The current Sign Up form uses email and password; Google sign-in is available from Login.",
    tip: "Already registered? Log in with the method you used before instead of creating a duplicate account.",
    audio: "account",
    path: signedIn ? "/dashboard/profile/edit" : "/signup",
    pathLabel: signedIn ? "Open My Profile" : "Open Sign Up",
  };

  if (track === "teacher") {
    const applicationPath = signedIn ? "/become-teacher" : "/signup";
    const planPath = isTeacher ? "/dashboard/teacher/subscription" : signedIn ? "/become-teacher" : "/signup";
    const dashboardPath = isTeacher ? "/dashboard" : signedIn ? "/become-teacher" : "/signup";
    const coursePath = isTeacher ? "/dashboard/courses/add" : signedIn ? "/become-teacher" : "/signup";
    const sharePath = isTeacher ? "/dashboard/referrals" : signedIn ? "/become-teacher" : "/signup";

    return [
      sharedWelcome,
      accountStep,
      {
        id: "teacher-application",
        title: "Set up your teacher profile",
        body: "Open Become a Teacher. Choose your experience level, add a title or area of expertise, select a category, and write an optional bio. Save the profile before moving on to the plan choices.",
        tip: "A clear expertise title and student-friendly bio make your teaching offer easier to understand.",
        audio: "teacherApply",
        path: applicationPath,
        pathLabel: signedIn ? "Open Become a Teacher" : "Open Sign Up first",
      },
      {
        id: "teacher-plan",
        title: "Choose a teacher plan",
        body: "Current plans: ₦12,500 monthly; ₦33,750 quarterly (shown as 10% off ₦37,500); or ₦135,000 yearly (shown as 10% off ₦150,000). Renewals are manual. Paystack checkout may add a processing fee, so review the total before confirming.",
        tip: "After payment, access may need administrator review. If you were charged, retry verification or contact support—don’t start another payment.",
        audio: "teacherPlan",
        path: planPath,
        pathLabel: isTeacher ? "Open My Subscription" : signedIn ? "Open Become a Teacher" : "Open Sign Up first",
      },
      {
        id: "teacher-dashboard",
        title: "Make the dashboard your home base",
        body: "Use My Profile to keep your name, phone, and public profile details current. My Subscription shows your teacher plan. Payout & Earnings is where you add bank details and request a payout; the Academy processes payout requests manually.",
        tip: "Your account email is read-only in profile settings. For bank details, open Payout & Earnings rather than the public profile form.",
        audio: "teacherDashboard",
        path: dashboardPath,
        pathLabel: isTeacher ? "Open Teacher Dashboard" : signedIn ? "Open Become a Teacher" : "Open Sign Up first",
      },
      {
        id: "teacher-course",
        title: "Build your first course",
        body: "In Add Course, enter a title, description, learner price, category, and a thumbnail. Then choose YouTube or another embeddable video URL, a PDF file or URL, or an HTML file or URL. PDF uploads have a 10 MB maximum. The price you enter is the amount learners pay.",
        tip: "Give each file or link a quick test before submitting so students can open the learning material.",
        audio: "teacherCourse",
        path: coursePath,
        pathLabel: isTeacher ? "Open Add Course" : signedIn ? "Open Become a Teacher" : "Open Sign Up first",
      },
      {
        id: "teacher-storefront",
        title: "Share your storefront",
        body: "After teacher approval, open Storefront & Referrals to copy your public storefront link or share it on WhatsApp. The page also shows storefront visits and verified referral activity. Your shareable storefront becomes available once your teacher profile is approved.",
        tip: "Share the public storefront link—not a private dashboard URL—with prospective learners.",
        audio: "teacherShare",
        path: sharePath,
        pathLabel: isTeacher ? "Open Storefront & Referrals" : signedIn ? "Open Become a Teacher" : "Open Sign Up first",
      },
    ];
  }

  const studentDashboardPath = user?.role === "student" ? "/dashboard/courses" : signedIn ? "/dashboard" : "/courses";

  return [
    sharedWelcome,
    accountStep,
    {
      id: "student-browse",
      title: "Find a course that fits",
      body: "Start at All Courses and browse the public titles, subjects, and prices. Opening full course details and enrolling requires a signed-in, email-verified account. Once you’re verified, open a course to check its description, available format, and enrollment button.",
      tip: "After verification, check the course details; the checkout amount is shown before you confirm payment.",
      audio: "studentBrowse",
      path: "/courses",
      pathLabel: "Open All Courses",
    },
    {
      id: "student-enroll",
      title: "Enroll one course at a time",
      body: "Students pay per course; the platform does not currently offer a student subscription. Free courses enroll instantly. Paid course enrollment uses Paystack, followed by payment verification before access is confirmed.",
      tip: "Chat Points, if you choose to top them up, are separate one-time packs—not a student subscription. If charged but not enrolled, retry verification or contact support; don’t pay again while a payment is being checked.",
      audio: "studentEnroll",
      path: "/courses",
      pathLabel: "Browse courses",
    },
    {
      id: "student-dashboard",
      title: "Pick up your learning in Dashboard",
      body: "Once enrolled, open Dashboard → Enrolled Courses, then choose a course to start or continue learning. Your profile and other learning tools are available from the dashboard menu too.",
      tip: "Keep the same account email throughout checkout so your enrollment is attached to the right profile.",
      audio: "studentDashboard",
      path: studentDashboardPath,
      pathLabel: user?.role === "student" ? "Open Enrolled Courses" : signedIn ? "Open Dashboard" : "Return to All Courses",
    },
  ];
}
