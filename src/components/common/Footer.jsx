import { FaWhatsapp } from "react-icons/fa";
import { Link } from "react-router";
import { Cookie } from "lucide-react";
import logo from "../../assets/logo.png";
import LanguageSwitcher from "./LanguageSwitcher";
import FooterSocialLinks from "./FooterSocialLinks";
import { openCookieSettings } from "../../utils/cookieConsent";
import { academyEmailHref, academyWhatsAppHref } from "../../utils/academyContactLinks";

export default function Footer() {
  return (
    <footer className="bg-zinc-950 border-t border-zinc-800 text-white py-12 px-6">
      <div className="max-w-7xl mx-auto grid grid-cols-1 md:grid-cols-5 gap-8">

        {/* Brand */}
        <div>
          <div className="flex items-center gap-3 mb-4">
            <img src={logo} alt="Creators Hub Academy" className="w-10 h-10 rounded-full object-cover" />
            <span className="font-bold text-white text-lg">
              Creators Hub <span className="text-yellow-400">Academy</span>
            </span>
          </div>
          <p className="text-sm text-gray-400 leading-relaxed">
            A premium online learning platform empowering creators, designers,
            and entrepreneurs to master in-demand digital skills.
          </p>
          <p className="text-yellow-400 text-xs mt-3 font-semibold tracking-wide">
            LEARN • GROW • CREATE
          </p>
          <p className="text-gray-500 text-xs mt-2">
            Stanley Chukwunonso Okonkwo<br />
            Lagos, Nigeria<br />
            <a href={academyEmailHref("general support")} className="hover:text-yellow-400">support@creatorshubacademy.com</a>
          </p>
        </div>

        {/* Quick Links */}
        <div>
          <h2 className="text-base font-bold mb-4 text-white uppercase tracking-wide">Quick Links</h2>
          <ul className="space-y-2 text-sm text-gray-400">
            <li><Link to="/" className="hover:text-yellow-400 transition-colors">Home</Link></li>
            <li><Link to="/courses" className="hover:text-yellow-400 transition-colors">All Courses</Link></li>
            <li><Link to="/about" className="hover:text-yellow-400 transition-colors">About</Link></li>
            <li><Link to="/faq" className="hover:text-yellow-400 transition-colors">FAQ</Link></li>
            <li><Link to="/contact" className="hover:text-yellow-400 transition-colors">Contact</Link></li>
            <li><Link to="/become-teacher" className="hover:text-yellow-400 transition-colors">Become a Teacher</Link></li>
          </ul>
        </div>

        {/* Categories */}
        <div>
          <h2 className="text-base font-bold mb-4 text-white uppercase tracking-wide">Top Categories</h2>
          <ul className="space-y-2 text-sm text-gray-400">
            <li><Link to={`/category/${encodeURIComponent("Design")}`} className="hover:text-yellow-400 transition-colors">Graphic Design</Link></li>
            <li><Link to={`/category/${encodeURIComponent("Video Production")}`} className="hover:text-yellow-400 transition-colors">Video Production</Link></li>
            <li><Link to={`/category/${encodeURIComponent("Marketing")}`} className="hover:text-yellow-400 transition-colors">Digital Marketing</Link></li>
            <li><Link to={`/category/${encodeURIComponent("Social Media")}`} className="hover:text-yellow-400 transition-colors">Social Media</Link></li>
            <li><Link to={`/category/${encodeURIComponent("Business")}`} className="hover:text-yellow-400 transition-colors">Business Skills</Link></li>
            <li><Link to={`/category/${encodeURIComponent("Content Creation")}`} className="hover:text-yellow-400 transition-colors">Content Creation</Link></li>
            <li><Link to={`/category/${encodeURIComponent("Web Development")}`} className="hover:text-yellow-400 transition-colors">Web Development</Link></li>
            <li><Link to={`/category/${encodeURIComponent("Artificial Intelligence")}`} className="hover:text-yellow-400 transition-colors">AI Tools</Link></li>
          </ul>
        </div>

        {/* Legal */}
        <div>
          <h2 className="text-base font-bold mb-4 text-white uppercase tracking-wide">Legal</h2>
          <ul className="space-y-2 text-sm text-gray-400">
            <li><Link to="/privacy-policy" className="hover:text-yellow-400 transition-colors">Privacy Policy</Link></li>
            <li><Link to="/cookie-policy" className="hover:text-yellow-400 transition-colors">Cookie Policy</Link></li>
            <li><Link to="/terms-of-service" className="hover:text-yellow-400 transition-colors">Terms of Service</Link></li>
            <li><Link to="/refund-policy" className="hover:text-yellow-400 transition-colors">Refund Policy</Link></li>
          </ul>
        </div>

        {/* WhatsApp Contact */}
        <div>
          <h2 className="text-base font-bold mb-4 text-white uppercase tracking-wide">Contact</h2>
          <div className="space-y-3 text-sm text-gray-400">
            <p>+234 813 443 8808</p>
            <a href={academyEmailHref("general support")} className="hover:text-yellow-400">support@creatorshubacademy.com</a>
            <p>Monday – Friday, 9:00 AM – 6:00 PM (WAT)</p>
            <a
              href={academyWhatsAppHref("general support")}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-2 bg-green-600 hover:bg-green-700 text-white px-4 py-2 rounded-lg font-semibold transition w-full justify-center"
            >
              <FaWhatsapp className="text-lg" />
              Chat on WhatsApp
            </a>
          </div>
        </div>
      </div>

      <FooterSocialLinks />

      <div className="mt-10 border-t border-zinc-800 pt-6 text-center text-gray-500 text-sm">
        © {new Date().getFullYear()} Creators Hub Academy. All rights reserved. — Skills Today • Success Tomorrow
        <span className="mt-2 flex items-center justify-center gap-4 flex-wrap">
          <LanguageSwitcher variant="footer" />
          <span className="inline-flex items-center gap-2">
            <Cookie className="h-3.5 w-3.5 text-zinc-600" />
            <button onClick={openCookieSettings} className="hover:text-yellow-400 transition-colors underline underline-offset-2">
              Cookie Settings
            </button>
          </span>
        </span>
      </div>
    </footer>
  );
}
