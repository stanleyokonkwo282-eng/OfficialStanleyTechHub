import { FaBookOpen, FaCertificate, FaBell, FaMoneyBillWave, FaChartBar, FaBullhorn, FaGraduationCap, FaSun, FaMoon, FaLock } from "react-icons/fa";
import { IoIosPerson } from "react-icons/io";
import { IoDocumentsSharp } from "react-icons/io5";
import { LuBookUser, LuShare2, LuLink } from "react-icons/lu";
import { MdAddToPhotos, MdUpload } from "react-icons/md";
import { PiChalkboardTeacherBold } from "react-icons/pi";
import { useState } from "react";
import { NavLink } from "react-router";
import { FaBars } from "react-icons/fa";
import useAuth from "../../hooks/useAuth";
import { useTheme } from "../../context/ThemeContext";
import { useForumAccess } from "../../providers/ForumAccessContext";

export default function DashboardSidebar() {
  const { user } = useAuth();
  const { access } = useForumAccess();
  const { theme, toggleTheme } = useTheme();
  // Full-parity mobile drawer: on phones the sidebar column is hidden, so the
  // SAME links are exposed through a floating hamburger + slide-in drawer.
  const [mobileOpen, setMobileOpen] = useState(false);
  const closeMobile = () => setMobileOpen(false);

  const linkStyle = ({ isActive }) =>
    isActive
      ? "text-yellow-400 bg-zinc-800 rounded-lg px-3 py-2 block"
      : "text-gray-300 hover:text-yellow-400 hover:bg-zinc-800 rounded-lg px-3 py-2 block transition-all";

  // Shared link set — rendered in the desktop sidebar AND the mobile drawer.
  const navLinks = (
    <>

        {/* Admin Links */}
        {user?.role === "admin" && (
          <NavLink to="/dashboard/teachers" className={linkStyle}>
            <LinkTile title="All Teachers">
              <PiChalkboardTeacherBold />
            </LinkTile>
          </NavLink>
        )}
        {user?.role === "admin" && (
          <NavLink to="/dashboard/users" className={linkStyle}>
            <LinkTile title="All Users">
              <LuBookUser />
            </LinkTile>
          </NavLink>
        )}
        {user?.role === "admin" && (
          <NavLink to="/dashboard/courses" className={linkStyle}>
            <LinkTile title="All Courses">
              <FaBookOpen />
            </LinkTile>
          </NavLink>
        )}
        {user?.role === "admin" && (
          <NavLink to="/dashboard/notifications" className={linkStyle}>
            <LinkTile title="Notifications">
              <FaBell />
            </LinkTile>
          </NavLink>
        )}
        {user?.role === "admin" && (
          <NavLink to="/dashboard/broadcasts" className={linkStyle}>
            <LinkTile title="Broadcasts & Ads">
              <FaBullhorn />
            </LinkTile>
          </NavLink>
        )}
        {user?.role === "admin" && (
          <NavLink to="/dashboard/social-links" className={linkStyle}>
            <LinkTile title="Social Links">
              <LuLink />
            </LinkTile>
          </NavLink>
        )}
        {user?.role === "admin" && (
          <NavLink to="/dashboard/certificates" className={linkStyle}>
            <LinkTile title="Certificates">
              <FaCertificate />
            </LinkTile>
          </NavLink>
        )}
        {["admin", "teacher"].includes(user?.role) && (
          <NavLink to="/dashboard/exams" className={linkStyle}>
            <LinkTile title="Exam Management">
              <FaGraduationCap />
            </LinkTile>
          </NavLink>
        )}
        {user?.role === "admin" && (
          <NavLink to="/dashboard/payouts" className={linkStyle}>
            <LinkTile title="Teacher Payouts">
              <FaMoneyBillWave />
            </LinkTile>
          </NavLink>
        )}
        {user?.role === "admin" && (
          <NavLink to="/dashboard/daily-summary" className={linkStyle}>
            <LinkTile title="Daily Summary">
              <FaChartBar />
            </LinkTile>
          </NavLink>
        )}
        {user?.role === "admin" && (
          <NavLink to="/dashboard/courses/bulk-import" className={linkStyle}>
            <LinkTile title="Bulk Import">
              <MdUpload />
            </LinkTile>
          </NavLink>
        )}
        {user?.role === "admin" && (
          <NavLink to="/dashboard/visits" className={linkStyle}>
            <LinkTile title="Site Visits">
              <FaChartBar />
            </LinkTile>
          </NavLink>
        )}

        {/* Student Links */}
        {user?.role === "student" && (
          <NavLink to="/dashboard/courses" className={linkStyle}>
            <LinkTile title="Enrolled Courses">
              <IoDocumentsSharp />
            </LinkTile>
          </NavLink>
        )}
        {/* Community Links — visible to every logged-in role (student, teacher, admin) */}
        {user && (
          <NavLink to="/dashboard/academy-portal" className={linkStyle}>
            <LinkTile title="Academy Portal">
              <FaGraduationCap />
            </LinkTile>
          </NavLink>
        )}
        {user && (
          <NavLink to="/dashboard/chat-forum" className={linkStyle}>
            <LinkTile title={<>Chat Forum {access?.allowed === false && <FaLock aria-label="Locked" className="ml-1 inline h-3 w-3 text-amber-400" />}</>}>
              <FaBookOpen />
            </LinkTile>
          </NavLink>
        )}
        {user && (
          <NavLink to="/dashboard/call-notifications" className={linkStyle}>
            <LinkTile title="Call Notifications"><FaBell /></LinkTile>
          </NavLink>
        )}
        {user && (
          <NavLink to="/dashboard/referrals" className={linkStyle}>
            <LinkTile title={user?.role === "teacher" ? "Storefront & Referrals" : "My Referrals"}>
              <LuShare2 />
            </LinkTile>
          </NavLink>
        )}

        {/* Teacher Links */}
        {user?.role === "teacher" && (
          <NavLink to="/dashboard/courses" className={linkStyle}>
            <LinkTile title="My Courses">
              <IoDocumentsSharp />
            </LinkTile>
          </NavLink>
        )}
        {user?.role === "teacher" && (
          <NavLink to="/dashboard/courses/add" className={linkStyle}>
            <LinkTile title="Add Course">
              <MdAddToPhotos />
            </LinkTile>
          </NavLink>
        )}
        {user?.role === "teacher" && (
          <NavLink to="/dashboard/teacher/payout" className={linkStyle}>
            <LinkTile title="Payout & Earnings">
              <FaMoneyBillWave />
            </LinkTile>
          </NavLink>
        )}
        {user?.role === "teacher" && (
          <NavLink to="/dashboard/teacher/subscription" className={linkStyle}>
            <LinkTile title="My Subscription">
              <FaCertificate />
            </LinkTile>
          </NavLink>
        )}

        {/* All Roles */}
        <NavLink to="/dashboard/profile" className={linkStyle}>
          <LinkTile title="My Profile">
            <IoIosPerson />
          </LinkTile>
        </NavLink>

        {/* Theme Toggle */}
        <button
          onClick={toggleTheme}
          className="flex items-center gap-3 text-base font-medium text-gray-300 hover:text-yellow-400 hover:bg-zinc-800 rounded-lg px-3 py-2 transition-all w-full"
        >
          {theme === "dark" ? <FaSun className="text-lg" /> : <FaMoon className="text-lg" />}
          {theme === "dark" ? "Light Mode" : "Dark Mode"}
        </button>
    </>
  );

  return (
    <>
      {/* Desktop sidebar (unchanged) */}
      <div className="w-3/12 bg-zinc-950 border-r border-zinc-800 text-white p-6 space-y-4 hidden md:block min-h-screen">
        <h2 className="text-xl font-bold mb-6 text-white">Dashboard</h2>
        <nav className="flex flex-col space-y-1">{navLinks}</nav>
      </div>

      {/* Mobile: floating hamburger button */}
      <button
        onClick={() => setMobileOpen(true)}
        aria-label="Open dashboard menu"
        className="md:hidden fixed bottom-4 right-4 z-30 bg-yellow-400 text-black p-3.5 rounded-full shadow-lg shadow-yellow-400/30"
      >
        <FaBars className="text-xl" />
      </button>

      {/* Mobile backdrop */}
      <div
        onClick={closeMobile}
        className={`md:hidden fixed inset-0 bg-black/70 z-40 transition-opacity duration-300 ${
          mobileOpen ? "opacity-100" : "opacity-0 pointer-events-none"
        }`}
      />

      {/* Mobile slide-in drawer — SAME links as desktop (full parity) */}
      <div
        className={`md:hidden fixed inset-y-0 left-0 w-72 max-w-[85vw] bg-zinc-950 border-r border-zinc-800 text-white z-50 transform transition-transform duration-300 overflow-y-auto ${
          mobileOpen ? "translate-x-0" : "-translate-x-full"
        }`}
      >
        <div className="flex items-center justify-between p-4 border-b border-zinc-800">
          <h2 className="text-xl font-bold text-white">Dashboard</h2>
          <button
            onClick={closeMobile}
            aria-label="Close dashboard menu"
            className="text-zinc-400 hover:text-white text-2xl leading-none px-2"
          >
            &times;
          </button>
        </div>
        <nav className="flex flex-col space-y-1 p-4" onClick={closeMobile}>
          {navLinks}
        </nav>
      </div>
    </>
  );
}

const LinkTile = ({ title, children }) => {
  return (
    <span className="flex items-center gap-3 text-base font-medium">
      <span className="text-lg">{children}</span>
      {title}
    </span>
  );
};
