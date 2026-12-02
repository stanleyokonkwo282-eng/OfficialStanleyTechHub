const SUPPORT_PHONE = "2348134438808";
// Keep the professional support@ display on the site, but deliver mailto links
// to the owner's active mailbox as requested.
const SUPPORT_EMAIL_DESTINATION = "creatorshubacademy3@gmail.com";

export function academyContactMessage(topic = "") {
  const subject = String(topic || "").trim();
  return `Hi Stanley, I found you through Creators Hub Academy. I'm contacting you about ${subject || "[topic]"}.`;
}

export function academyWhatsAppHref(topic = "") {
  return `https://wa.me/${SUPPORT_PHONE}?text=${encodeURIComponent(academyContactMessage(topic))}`;
}

export function academyEmailHref(topic = "general support") {
  const subject = `Creators Hub Academy — ${String(topic || "general enquiry").trim()}`;
  return `mailto:${SUPPORT_EMAIL_DESTINATION}?subject=${encodeURIComponent(subject)}&body=${encodeURIComponent(`${academyContactMessage(topic)}\n\n`)}`;
}
