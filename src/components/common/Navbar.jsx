import { useMutation } from "@tanstack/react-query";
import { MdArrowRight, MdNotificationsActive } from "react-icons/md";
import { TiThMenu } from "react-icons/ti";
import { FaSun, FaMoon, FaVolumeUp, FaVolumeMute } from "react-icons/fa";
import { Link, NavLink } from "react-router";
import { toast } from "react-toastify";
import { motion, useScroll, useTransform } from "framer-motion";
import logo from "../../assets/logo.png";
import LanguageSwitcher from "./LanguageSwitcher";
import useAuth from "../../hooks/useAuth";
import { NotificationContext } from "../../providers/NotificationContext";
import { useContext, useEffect, useRef, useState } from "react";
import { useTheme } from "../../context/ThemeContext";
import { isSoundEnabled, toggleSoundEnabled, playNotificationSound, subscribeSoundEnabled } from "../../utils/sound";
import { callNotificationTitle, callDurationText } from "../../utils/callNotificationText";

export default function Navbar() {
  const { user, isUserLoading, userLogout } = useAuth();
  const {
    notifications,
    unreadCount,
    markAsRead,
    markAllAsRead,
    pushEnabled, pushBusy, pushError, enablePush, disablePush, chatAccessAllowed,
  } = useContext(NotificationContext);
  const { theme, toggleTheme } = useTheme();
  const { scrollY } = useScroll();
  const navBackground = useTransform(scrollY, [0, 100], ["rgba(0,0,0,0.8)", "rgba(0,0,0,0.95)"]);
  const navBlur = useTransform(scrollY, [0, 100], ["blur(0px)", "blur(12px)"]);
  const [showDropdown, setShowDropdown] = useState(false);
  const dropdownRef = useRef(null);
  // Notification-sound mute toggle (persists in localStorage via sound util).
  const [soundOn, setSoundOn] = useState(isSoundEnabled());

  const handleToggleSound = () => {
    const next = toggleSoundEnabled();
    setSoundOn(next);
    // Preview the chime when re-enabling so the user hears what they turned on.
    if (next) playNotificationSound();
  };

  useEffect(() => subscribeSoundEnabled(setSoundOn), []);

  useEffect(() => {
    const handleClickOutside = (event) => {
      if (dropdownRef.current && !dropdownRef.current.contains(event.target)) {
        setShowDropdown(false);
      }
    };
    document.addEventListener("mousedown", handleClickOutside);
    return () => document.removeEventListener("mousedown", handleClickOutside);
  }, []);

  const logoutMutation = useMutation({
    mutationFn: userLogout,
    onSuccess: () => {
      toast.success("Logged out successfully!");
    },
    onError: (error) => {
      toast.error("Logout failed!");
      console.error(error);
    },
  });

  const linkStyle = ({ isActive }) =>
    isActive ? "text-yellow-400 font-semibold" : "font-semibold text-white hover:text-yellow-400 transition-colors";

  const links = (
    <>
      <li>
        <NavLink to="/" className={linkStyle}>
          Home
        </NavLink>
      </li>
      <li>
        <NavLink to="/courses" className={linkStyle}>
          All Courses
        </NavLink>
      </li>
      <li>
        <NavLink to="/become-teacher" className={linkStyle}>
          Teach on Creators Hub
        </NavLink>
      </li>

      {/* Dashboard links only visible on mobile */}
      <hr className="md:hidden my-2 border-zinc-700" />

      {user?.role === "admin" && (
        <li className="md:hidden">
          <NavLink to="/dashboard/teachers" className={linkStyle}>
            All Teachers
          </NavLink>
        </li>
      )}

      {user?.role === "admin" && (
        <li className="md:hidden">
          <NavLink to="/dashboard/users" className={linkStyle}>
            All Users
          </NavLink>
        </li>
      )}

      {user?.role === "admin" && (
        <li className="md:hidden">
          <NavLink to="/dashboard/courses" className={linkStyle}>
            All Courses
          </NavLink>
        </li>
      )}

      {user?.role === "admin" && (
        <li className="md:hidden">
          <NavLink to="/dashboard/notifications" className={linkStyle}>
            Notifications
          </NavLink>
        </li>
      )}

      {user?.role === "student" && (
        <li className="md:hidden">
          <NavLink to="/dashboard/courses" className={linkStyle}>
            Enrolled Courses
          </NavLink>
        </li>
      )}

      {user?.role === "teacher" && (
        <li className="md:hidden">
          <NavLink to="/dashboard/courses" className={linkStyle}>
            My Courses
          </NavLink>
        </li>
      )}

      {user?.role === "teacher" && (
        <li className="md:hidden">
          <NavLink to="/dashboard/courses/add" className={linkStyle}>
            Add Course
          </NavLink>
        </li>
      )}

      {/* Community links (mobile dropdown) — visible to every logged-in user */}
      {user && (
        <li className="md:hidden">
          <NavLink to="/dashboard/academy-portal" className={linkStyle}>
            Academy Portal
          </NavLink>
        </li>
      )}

      {user && (
        <li className="md:hidden">
          <NavLink to="/dashboard/chat-forum" className={linkStyle}>
            Chat Forum
          </NavLink>
        </li>
      )}

      {user && (
        <li className="md:hidden">
          <NavLink to="/dashboard/referrals" className={linkStyle}>
            {user.role === "teacher" ? "Storefront & Referrals" : "My Referrals"}
          </NavLink>
        </li>
      )}

      {user && (
        <li className="md:hidden">
          <NavLink to="/dashboard/profile" className={linkStyle}>
            My Profile
          </NavLink>
        </li>
      )}
    </>
  );

  return (
    <motion.nav
      style={{ backgroundColor: navBackground, backdropFilter: navBlur }}
      className="sticky top-0 z-50 border-b border-zinc-800 shadow-lg px-4"
    >
      <div className="navbar">
        <div className="navbar-start">
          <div className="dropdown">
            <div
              tabIndex={0}
              role="button"
              className="btn btn-ghost lg:hidden text-2xl text-white"
            >
              <TiThMenu />
            </div>
            <ul
              tabIndex={0}
              className="menu menu-sm dropdown-content bg-zinc-950 border border-zinc-800 rounded-box z-50 w-52 p-2 shadow"
            >
              {links}
            </ul>
          </div>

          {/* Logo */}
          <Link to="/" className="flex items-center gap-2">
            <img
              src={logo}
              alt="Creators Hub Academy"
              className="w-10 h-10 rounded-full object-cover"
            />
            <span className="text-lg font-bold text-white hidden sm:block">
              Creators Hub <span className="text-yellow-400">Academy</span>
            </span>
          </Link>
        </div>

        <div className="navbar-center hidden lg:flex">
          <ul className="menu menu-horizontal px-1">{links}</ul>
        </div>

        <div className="navbar-end">
          {/* Site language — full-page translation */}
          <LanguageSwitcher />
          <button
            onClick={handleToggleSound}
            className="p-2 text-white hover:text-yellow-400 transition-colors"
            aria-label={soundOn ? "Mute notification sound" : "Unmute notification sound"}
            title={soundOn ? "Notification sound: ON (click to mute)" : "Notification sound: OFF (click to unmute)"}
          >
            {soundOn ? <FaVolumeUp className="text-xl" /> : <FaVolumeMute className="text-xl text-gray-500" />}
          </button>
          <button
            onClick={toggleTheme}
            className="p-2 text-white hover:text-yellow-400 transition-colors"
            aria-label="Toggle theme"
          >
            {theme === "dark" ? <FaSun className="text-xl" /> : <FaMoon className="text-xl" />}
          </button>
          <UserData
            user={user}
            isUserLoading={isUserLoading}
            logoutMutation={logoutMutation}
            notifications={notifications}
            unreadCount={unreadCount}
            setShowDropdown={setShowDropdown}
            showDropdown={showDropdown}
            dropdownRef={dropdownRef}
            markAsRead={markAsRead}
            markAllAsRead={markAllAsRead}
            pushEnabled={pushEnabled}
            pushBusy={pushBusy}
            pushError={pushError}
            enablePush={enablePush}
            disablePush={disablePush}
            chatAccessAllowed={chatAccessAllowed}
          />
        </div>
      </div>
    </motion.nav>
  );
}

const UserData = ({ user, isUserLoading, logoutMutation, notifications, unreadCount, setShowDropdown, showDropdown, dropdownRef, markAsRead, markAllAsRead, pushEnabled, pushBusy, pushError, enablePush, disablePush, chatAccessAllowed }) => {
  if (isUserLoading)
    return <span className="loading loading-spinner loading-lg text-yellow-400"></span>;

  if (!user)
    return (
      <Link to="/login" className="btn bg-yellow-400 text-black border-none hover:bg-yellow-500 font-bold">
        Login
      </Link>
    );

  return (
    <div className="flex items-center gap-3">
      {(
        <div className="relative" ref={dropdownRef}>
          <button
            onClick={() => setShowDropdown(!showDropdown)}
            aria-label="Notifications"
            aria-expanded={showDropdown}
            className="relative p-2 text-white hover:text-yellow-400 transition-colors"
          >
            <MdNotificationsActive className="text-2xl" />
            {unreadCount > 0 && (
              <span className="absolute -top-1 -right-1 bg-red-500 text-white text-xs rounded-full w-5 h-5 flex items-center justify-center">
                {unreadCount > 9 ? "9+" : unreadCount}
              </span>
            )}
          </button>

          {showDropdown && (
            <div className="absolute right-0 mt-2 w-[min(20rem,calc(100vw-1rem))] bg-zinc-950 border border-zinc-800 rounded-box shadow-xl z-50 max-h-[min(34rem,75vh)] overflow-y-auto">
              <div className="p-3 border-b border-zinc-800 flex items-center justify-between gap-2">
                <h3 className="text-white font-semibold">
                  Notifications
                  {unreadCount > 0 && (
                    <span className="ml-2 text-xs font-normal text-gray-400">
                      {unreadCount} new
                    </span>
                  )}
                </h3>
                {unreadCount > 0 && (
                  <button
                    onClick={() => {
                      markAllAsRead?.();
                    }}
                    className="shrink-0 rounded-md bg-yellow-400/90 px-2 py-1 text-[11px] font-semibold text-black hover:bg-yellow-500 transition-colors"
                  >
                    Mark all as read
                  </button>
                )}
              </div>
              {notifications.length === 0 ? (
                <p className="text-gray-400 text-sm p-3">No notifications yet</p>
              ) : (
                notifications.slice(0, 5).map((notif) => {
                  const isUnread = !notif.read;
                  return (
                    <Link
                      key={`${notif.kind}-${notif._id}`}
                      to={notif.kind === "call" ? "/dashboard/call-notifications" : "/dashboard/notifications"}
                      className={`flex items-start gap-2 p-3 border-b border-zinc-800/50 last:border-0 transition-colors ${
                        isUnread ? "bg-yellow-400/5 hover:bg-zinc-800" : "hover:bg-zinc-800"
                      }`}
                      onClick={() => {
                        if (isUnread) markAsRead?.(notif._id, notif.kind);
                        setShowDropdown(false);
                      }}
                    >
                      {isUnread && (
                        <span
                          className="mt-1.5 h-2 w-2 shrink-0 rounded-full bg-yellow-400"
                          aria-hidden
                        />
                      )}
                      <div className="min-w-0">
                        <p
                          className={`text-sm ${
                            isUnread ? "font-semibold text-white" : "text-gray-300"
                          }`}
                        >
                          {notif.kind === "call" ? callNotificationTitle(notif) : <>
                            {notif.type === "user_joined" && `🆕 New ${notif.meta?.role || "user"} joined`}
                            {notif.type === "user_login" && `🔑 ${notif.meta?.role || "User"} login: ${notif.studentName}`}
                            {notif.type === "user_logout" && `🚪 ${notif.meta?.role || "User"} logout: ${notif.studentName}`}
                            {notif.type === "course_joined" && `📚 New enrollment: ${notif.courseTitle}`}
                            {notif.type === "exam_completed" && `🎓 Exam completed: ${notif.courseTitle}`}
                            {notif.type === "certificate_payment" && "💳 Certificate payment"}
                            {notif.type === "site_visit" && (notif.meta?.authenticated ? `👁️ ${notif.meta?.userName || notif.studentName} visited ${notif.meta?.page || "site"}` : "👁️ New site visit")}
                          </>}
                        </p>
                        {notif.kind === "call" && callDurationText(notif) && <p className="text-xs text-amber-300 mt-1">{callDurationText(notif)}</p>}
                        <p className="text-xs text-gray-400 mt-1">
                          {new Date(notif.endedAt || notif.createdAt).toLocaleString()}
                        </p>
                      </div>
                    </Link>
                  );
                })
              )}
              {chatAccessAllowed ? <Link to="/dashboard/call-notifications" className="block p-3 text-center text-yellow-400 hover:bg-zinc-800 text-sm font-medium" onClick={() => setShowDropdown(false)}>
                View all call notifications
              </Link> : <Link to="/dashboard/chat-forum" className="block p-3 text-center text-yellow-400 hover:bg-zinc-800 text-sm font-medium" onClick={() => setShowDropdown(false)}>
                View Chat Forum access
              </Link>}
              {user.role === "admin" && <Link to="/dashboard/notifications" className="block p-2 text-center text-gray-300 hover:bg-zinc-800 text-xs" onClick={() => setShowDropdown(false)}>View admin activity</Link>}
              {chatAccessAllowed && <div className="p-3 border-t border-zinc-800">
                <button type="button" onClick={pushEnabled ? disablePush : enablePush} disabled={pushBusy} className="w-full rounded-lg border border-amber-500/40 px-3 py-2 text-xs font-bold text-amber-200 hover:bg-amber-500/10 disabled:opacity-50">
                  {pushBusy ? "Updating call alerts…" : pushEnabled ? "Turn off call alerts on this device" : "Enable closed-site call alerts"}
                </button>
                <p className="mt-2 text-[10px] leading-relaxed text-gray-400">Requires permission and background support. Closed-site alerts use your device’s notification sound; custom ringtones play while Academy is open. Open an alert to answer. On iPhone/iPad, add the site to your Home Screen first.</p>
                {pushError && <p role="alert" className="mt-2 text-xs text-rose-300">{pushError}</p>}
              </div>}
            </div>
          )}
        </div>
      )}

      <div className="dropdown dropdown-end">
        <div tabIndex={1} role="button">
          <img
            src={user.photoURL || logo}
            alt="profile"
            className="w-10 h-10 rounded-full ring-2 ring-yellow-400 hover:ring-4 transition-all duration-300 cursor-pointer object-cover"
            onError={(e) => { e.target.src = logo; }}
          />
        </div>

        <ul
          tabIndex={1}
          className="menu menu-sm dropdown-content bg-zinc-950 border border-zinc-800 rounded-box z-50 mt-3 w-52 p-2 shadow right-0"
        >
          <li>
            <p className="font-semibold text-center text-yellow-400 py-1">
              {user?.displayName}
            </p>
          </li>
          <li>
            <Link to="/dashboard/profile" className="text-gray-300 hover:text-yellow-400">
              <MdArrowRight />
              Profile
            </Link>
          </li>
          <li>
            <Link to="/dashboard" className="text-gray-300 hover:text-yellow-400">
              <MdArrowRight />
              Dashboard
            </Link>
          </li>
          <li>
            <button
              onClick={() => logoutMutation.mutate()}
              className="w-full text-left text-red-400 hover:text-red-300 px-2 py-2 rounded"
            >
              <MdArrowRight />
              Logout
            </button>
          </li>
        </ul>
      </div>
    </div>
  );
};
