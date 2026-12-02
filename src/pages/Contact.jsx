import HeadTag from "../components/common/HeadTag";
import { academyEmailHref, academyWhatsAppHref } from "../utils/academyContactLinks";

export default function Contact() {
  return (
    <div className="min-h-screen bg-black text-white py-16 px-6">
      <div className="max-w-3xl mx-auto">
        <HeadTag
          title="Contact Us | Creators Hub Academy"
          description="Contact Creators Hub Academy — support, partnerships, and general enquiries. Email support@creatorshubacademy.com or WhatsApp +234 813 443 8808."
          path="/contact"
        />
        <h1 className="text-4xl font-black text-white mb-4">Contact Us</h1>
        <p className="text-gray-400 mb-3">
          Creators Hub Academy is operated by Stanley Chukwunonso Okonkwo. Reach out for support, partnerships, or general enquiries.
        </p>
        <p className="text-gray-500 text-sm mb-8">
          The WhatsApp and email links start with a short note identifying Creators Hub Academy. Please review and send it; no message is sent automatically.
        </p>

        <div className="bg-zinc-950 border border-zinc-800 rounded-2xl p-6 md:p-8 space-y-6">
          <div>
            <h2 className="text-xl font-bold text-white mb-2">Email</h2>
            <a className="text-yellow-400 underline" href={academyEmailHref("support, partnership, or general enquiry")}>support@creatorshubacademy.com</a>
          </div>
          <div>
            <h2 className="text-xl font-bold text-white mb-2">WhatsApp</h2>
            <a className="text-yellow-400 underline" href={academyWhatsAppHref("support, partnership, or general enquiry")} target="_blank" rel="noreferrer">+234 813 443 8808</a>
          </div>
          <div>
            <h2 className="text-xl font-bold text-white mb-2">Business Hours</h2>
            <p className="text-gray-300">Monday – Friday, 9:00 AM – 6:00 PM (WAT)</p>
          </div>
          <div>
            <h2 className="text-xl font-bold text-white mb-2">Operator</h2>
            <p className="text-gray-300">Stanley Chukwunonso Okonkwo</p>
            <p className="text-gray-400 text-sm">Lagos, Nigeria</p>
          </div>

          <div className="border-t border-zinc-800 pt-6">
            <h2 className="text-xl font-bold text-white mb-2">Account recovery</h2>
            <p className="text-gray-300">Use the email or WhatsApp link above to contact support. Please do not send your password, one-time code or verification link. If you are recovering a purchase, keep the original payment reference and do not pay again.</p>
          </div>
        </div>
      </div>
    </div>
  );
}
