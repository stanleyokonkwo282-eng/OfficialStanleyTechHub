const SUPPORT_PHONE = "2348134438808";
const SUPPORT_EMAIL = "support@creatorshubacademy.com";

export function academyContactMessage(topic = "") {
  const subject = String(topic || "").trim();
  return `Hi Stanley, I found you through Creators Hub Academy.${subject ? ` I'm contacting you about ${subject}.` : " I'm reaching out about: "}`;
}

export function academyWhatsAppHref(topic = "") {
  return `https://wa.me/${SUPPORT_PHONE}?text=${encodeURIComponent(academyContactMessage(topic))}`;
}

export function academyEmailHref(topic = "general support") {
  const subject = `Creators Hub Academy — ${String(topic || "general enquiry").trim()}`;
  return `mailto:${SUPPORT_EMAIL}?subject=${encodeURIComponent(subject)}&body=${encodeURIComponent(`${academyContactMessage(topic)}\n\n`)}`;
}
