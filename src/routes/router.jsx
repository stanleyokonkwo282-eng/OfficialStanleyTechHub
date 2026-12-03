import { createBrowserRouter } from "react-router";
import { lazy } from "react";
import App from "../App";
import Home from "../pages/Home";
import Login from "../pages/Login";
import Signup from "../pages/Signup";
import VerifyEmail from "../pages/VerifyEmail";
import Courses from "../pages/Courses";
import CourseDetails from "../pages/student/CourseDetails";
import CoursePlayer from "../pages/student/CoursePlayer";
import PdfCoursePlayer from "../pages/student/PdfCoursePlayer";
import HandbookViewer from "../pages/student/HandbookViewer";
import DashBoard from "../pages/common/Dashboard";
import PrivateRoute from "./PrivateRoute";
import RoleBasedRoute from "./RoleBasedRoute";
import RouteErrorPage from "../pages/common/RouteErrorPage";
import LazyPage from "../components/common/LazyPage";
import { ChatForumRoute, RequireForum } from "../components/common/ForumGate";

const lazyImport = (importFn) => {
  const Component = lazy(importFn);
  return () => (
    <LazyPage>
      <Component />
    </LazyPage>
  );
};

const About = lazyImport(() => import("../pages/About"));
const Portfolio = lazyImport(() => import("../pages/Portfolio"));
const Contact = lazyImport(() => import("../pages/Contact"));
const ManageCertificates = lazyImport(() => import("../pages/admin/ManageCertificates"));
const ManageBroadcasts = lazyImport(() => import("../pages/admin/ManageBroadcasts"));
const ManageSocialLinks = lazyImport(() => import("../pages/admin/ManageSocialLinks"));
const AdminManagePayouts = lazyImport(() => import("../pages/admin/AdminManagePayouts"));
const AdminDailySummary = lazyImport(() => import("../pages/admin/AdminDailySummary"));
const ManageCourses = lazyImport(() => import("../pages/admin/ManageCourses"));
const AdminNotifications = lazyImport(() => import("../pages/admin/AdminNotifications"));
const CallNotifications = lazyImport(() => import("../pages/common/CallNotifications"));
const ManageTeachers = lazyImport(() => import("../pages/admin/ManageTeachers"));
const ManageUsers = lazyImport(() => import("../pages/admin/ManageUsers"));
const ManageVisits = lazyImport(() => import("../pages/admin/ManageVisits"));
const BulkImportCourses = lazyImport(() => import("../pages/admin/BulkImportCourses"));
const BeTeacher = lazyImport(() => import("../pages/BeTeacher"));
const CategoryCourses = lazyImport(() => import("../pages/CategoryCourses"));
const CourseDash = lazyImport(() => import("../pages/common/CourseDash"));
const Profile = lazyImport(() => import("../pages/common/Profile"));
const ProfileEdit = lazyImport(() => import("../pages/common/ProfileEdit"));
const ContinueLearning = lazyImport(() => import("../pages/common/ContinueLearning"));
const AcademyPortal = lazyImport(() => import("../components/common/AcademyPortal"));
const FAQ = lazyImport(() => import("../pages/Faq"));
const NotFound = lazyImport(() => import("../pages/NotFound"));
const PrivacyPolicy = lazyImport(() => import("../pages/PrivacyPolicy"));
const CookiePolicy = lazyImport(() => import("../pages/CookiePolicy"));
const TermsOfService = lazyImport(() => import("../pages/TermsOfService"));
const RefundPolicy = lazyImport(() => import("../pages/RefundPolicy"));
const Unauthorized = lazyImport(() => import("../pages/Unauthorized"));
const VerifyCertificate = lazyImport(() => import("../pages/VerifyCertificate"));
const CourseAssignments = lazyImport(() => import("../pages/student/CourseAssignments"));
const Certificate = lazyImport(() => import("../pages/student/Certificate"));
const ExamPage = lazyImport(() => import("../pages/student/ExamPage"));
const ManageExams = lazyImport(() => import("../pages/admin/ManageExams"));
const Referrals = lazyImport(() => import("../pages/student/Referrals"));
const StudentChatForum = lazyImport(() => import("../pages/student/StudentChatForum"));
const ChatPlans = lazyImport(() => import("../pages/student/ChatPlans"));
const StripeWrapper = lazyImport(() => import("../pages/student/StripeWrapper"));
const AddCourse = lazyImport(() => import("../pages/teacher/AddCourse"));
const CourseSummery = lazyImport(() => import("../pages/teacher/CourseSummery"));
const TeacherPayout = lazyImport(() => import("../pages/teacher/TeacherPayout"));
const TeacherSubscription = lazyImport(() => import("../pages/teacher/TeacherSubscription"));
const TeacherSubscriptionReturn = lazyImport(() => import("../pages/teacher/TeacherSubscriptionReturn"));
const PublicProfile = lazyImport(() => import("../pages/common/PublicProfile"));
const Storefront = lazyImport(() => import("../pages/Storefront"));
const ResetPassword = lazyImport(() => import("../pages/ResetPassword"));

const router = createBrowserRouter([
  {
    path: "/",
    element: <App />,
    errorElement: <RouteErrorPage />,
    children: [
      { index: true, element: <Home /> },
      { path: "/about", element: <About /> },
      { path: "/portfolio", element: <Portfolio /> },
      { path: "/contact", element: <Contact /> },
      { path: "/faq", element: <FAQ /> },
      { path: "/privacy-policy", element: <PrivacyPolicy /> },
      { path: "/cookie-policy", element: <CookiePolicy /> },
      { path: "/terms-of-service", element: <TermsOfService /> },
      { path: "/refund-policy", element: <RefundPolicy /> },
      { path: "/courses", element: <Courses /> },
      { path: "/store/:referralCode", element: <Storefront /> },
      { path: "/category/:category", element: <CategoryCourses /> },
      { path: "/login", element: <Login /> },
      { path: "/signup", element: <Signup /> },
      { path: "/verify-email", element: <VerifyEmail /> },
      { path: "/reset-password", element: <ResetPassword /> },
      { path: "/verify/:certificateId", element: <VerifyCertificate /> },
      { path: "/verify", element: <VerifyCertificate /> },
      {
        path: "/become-teacher",
        element: (
          <PrivateRoute>
            <BeTeacher />
          </PrivateRoute>
        ),
      },
      {
        path: "/courses/:id",
        element: (
          <PrivateRoute>
            <CourseDetails />
          </PrivateRoute>
        ),
      },
      {
        path: "/payment/:id",
        element: (
          <PrivateRoute>
            <StripeWrapper />
          </PrivateRoute>
        ),
      },
      {
        path: "/dashboard",
        element: (
          <PrivateRoute>
            <DashBoard />
          </PrivateRoute>
        ),
        children: [
          { index: true, element: <Profile /> },
          { path: "profile", element: <Profile /> },
          {
            path: "continue",
            element: (
              <PrivateRoute>
                <ContinueLearning />
              </PrivateRoute>
            ),
          },
          {
            path: "academy-portal",
            element: (
              <PrivateRoute>
                <AcademyPortal />
              </PrivateRoute>
            ),
          },
          {
            path: "referrals",
            element: (
              <PrivateRoute>
                <Referrals />
              </PrivateRoute>
            ),
          },
          {
            path: "chat-forum",
            element: (
              <PrivateRoute>
                <ChatForumRoute><StudentChatForum /></ChatForumRoute>
              </PrivateRoute>
            ),
          },
          { path: "chat-plans", element: <PrivateRoute><ChatPlans /></PrivateRoute> },
          {
            path: "courses/add",
            element: (
              <RoleBasedRoute allowedRoles={["teacher"]}>
                <AddCourse />
              </RoleBasedRoute>
            ),
          },
          {
            path: "courses/:courseId",
            element: (
              <RoleBasedRoute allowedRoles={["teacher", "admin"]}>
                <CourseSummery />
              </RoleBasedRoute>
            ),
          },
          { path: "courses", element: <CourseDash /> },
          {
            path: "assignments/:courseId",
            element: (
              <RoleBasedRoute allowedRoles={["student"]}>
                <CourseAssignments />
              </RoleBasedRoute>
            ),
          },
          {
            path: "teachers",
            element: (
              <RoleBasedRoute allowedRoles={["admin"]}>
                <ManageTeachers />
              </RoleBasedRoute>
            ),
          },
          {
            path: "users",
            element: (
              <RoleBasedRoute allowedRoles={["admin"]}>
                <ManageUsers />
              </RoleBasedRoute>
            ),
          },
          {
            path: "admin/courses",
            element: (
              <RoleBasedRoute allowedRoles={["admin"]}>
                <ManageCourses />
              </RoleBasedRoute>
            ),
          },
          {
            path: "certificates",
            element: (
              <RoleBasedRoute allowedRoles={["admin"]}>
                <ManageCertificates />
              </RoleBasedRoute>
            ),
          },
          {
            path: "exams",
            element: (
              <RoleBasedRoute allowedRoles={["admin", "teacher"]}>
                <ManageExams />
              </RoleBasedRoute>
            ),
          },
          {
            path: "payouts",
            element: (
              <RoleBasedRoute allowedRoles={["admin"]}>
                <AdminManagePayouts />
              </RoleBasedRoute>
            ),
          },
          {
            path: "daily-summary",
            element: (
              <PrivateRoute>
                <AdminDailySummary />
              </PrivateRoute>
            ),
          },
          {
            path: "visits",
            element: (
              <RoleBasedRoute allowedRoles={["admin"]}>
                <ManageVisits />
              </RoleBasedRoute>
            ),
          },
          {
            path: "notifications",
            element: (
              <RoleBasedRoute allowedRoles={["admin"]}>
                <AdminNotifications />
              </RoleBasedRoute>
            ),
          },
          { path: "call-notifications", element: <RequireForum><CallNotifications /></RequireForum> },
          {
            path: "broadcasts",
            element: (
              <RoleBasedRoute allowedRoles={["admin"]}>
                <ManageBroadcasts />
              </RoleBasedRoute>
            ),
          },
          {
            path: "social-links",
            element: (
              <RoleBasedRoute allowedRoles={["admin"]}>
                <ManageSocialLinks />
              </RoleBasedRoute>
            ),
          },
          {
            path: "courses/bulk-import",
            element: (
              <RoleBasedRoute allowedRoles={["admin"]}>
                <BulkImportCourses />
              </RoleBasedRoute>
            ),
          },
          {
            path: "profile/edit",
            element: (
              <PrivateRoute>
                <ProfileEdit />
              </PrivateRoute>
            ),
          },
          {
            path: "profile/:identifier",
            element: (
              <PrivateRoute>
                <PublicProfile />
              </PrivateRoute>
            ),
          },
          {
            path: "teacher/payout",
            element: (
              <RoleBasedRoute allowedRoles={["teacher"]}>
                <TeacherPayout />
              </RoleBasedRoute>
            ),
          },
          { path: "teacher/subscription/verify/:reference", element: <TeacherSubscriptionReturn /> },
          {
            path: "teacher/subscription",
            element: (
              <RoleBasedRoute allowedRoles={["teacher"]}>
                <TeacherSubscription />
              </RoleBasedRoute>
            ),
          },
        ],
      },
      {
        path: "/dashboard/learn/:courseId",
        element: (
          <PrivateRoute>
            <CoursePlayer />
          </PrivateRoute>
        ),
      },
      {
        path: "/dashboard/learn-pdf/:courseId",
        element: (
          <PrivateRoute>
            <PdfCoursePlayer />
          </PrivateRoute>
        ),
      },
      {
        path: "/dashboard/handbook/:courseId",
        element: (
          <PrivateRoute>
            <HandbookViewer />
          </PrivateRoute>
        ),
      },
      {
        path: "/dashboard/certificate/:courseId",
        element: (
          <PrivateRoute>
            <Certificate />
          </PrivateRoute>
        ),
      },
      {
        path: "/dashboard/exam/:courseId",
        element: (
          <PrivateRoute>
            <ExamPage />
          </PrivateRoute>
        ),
      },
      { path: "/unauthorized", element: <Unauthorized /> },
      { path: "*", element: <NotFound /> },
    ],
  },
]);

export default router;
