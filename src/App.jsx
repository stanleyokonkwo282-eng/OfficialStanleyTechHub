import { Outlet } from "react-router";
import { ToastContainer } from "react-toastify";
import "react-toastify/dist/ReactToastify.css";
import "slick-carousel/slick/slick-theme.css";
import "slick-carousel/slick/slick.css";
import "./App.css";
import Footer from "./components/common/Footer";
import GoToTopButton from "./components/common/GoToTopButton";
import CookieConsent from "./components/common/CookieConsent";
import GuidedOnboarding from "./components/common/GuidedOnboarding";
import Navbar from "./components/common/Navbar";
import ErrorBoundary from "./components/common/ErrorBoundary";
import { AuthProvider } from "./providers/AuthProvider";
import { NotificationProvider } from "./providers/NotificationContext";
import { ForumCallingProvider } from "./providers/ForumCallingContext";
import { ForumAccessProvider } from "./providers/ForumAccessContext";

function App() {
  return (
    <ErrorBoundary>
      <AuthProvider>
        <ForumAccessProvider>
          <NotificationProvider>
            <ForumCallingProvider>
              <Navbar />
              <Outlet />
              <Footer />
              <ToastContainer position="top-right" autoClose={3000} />
              <GoToTopButton />
              <CookieConsent />
              <GuidedOnboarding />
              {/* Hidden host for the Google Translate widget (driven by LanguageSwitcher). */}
              <div id="chub-google-translate" aria-hidden="true" style={{ display: "none" }} />
            </ForumCallingProvider>
          </NotificationProvider>
        </ForumAccessProvider>
      </AuthProvider>
    </ErrorBoundary>
  );
}

export default App;

