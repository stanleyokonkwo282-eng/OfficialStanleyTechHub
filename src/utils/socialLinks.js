import axios from "axios";
import {
  FaBluesky, FaDiscord, FaFacebookF, FaInstagram, FaLinkedinIn,
  FaPinterestP, FaRedditAlien, FaSnapchat, FaTelegram, FaThreads,
  FaTiktok, FaTwitch, FaWhatsapp, FaXTwitter, FaYoutube,
} from "react-icons/fa6";
import { FaGlobe } from "react-icons/fa";

// Keep the IDs and labels aligned with the backend's public-link validator.
export const SOCIAL_PLATFORMS = [
  { id: "facebook", label: "Facebook", icon: FaFacebookF, placeholder: "facebook.com/your-page" },
  { id: "tiktok", label: "TikTok", icon: FaTiktok, placeholder: "tiktok.com/@yourname" },
  { id: "instagram", label: "Instagram", icon: FaInstagram, placeholder: "instagram.com/yourname" },
  { id: "youtube", label: "YouTube", icon: FaYoutube, placeholder: "youtube.com/@yourchannel" },
  { id: "pinterest", label: "Pinterest", icon: FaPinterestP, placeholder: "pinterest.com/yourname" },
  { id: "threads", label: "Threads", icon: FaThreads, placeholder: "threads.net/@yourname" },
  { id: "x", label: "X (Twitter)", icon: FaXTwitter, placeholder: "x.com/yourname" },
  { id: "linkedin", label: "LinkedIn", icon: FaLinkedinIn, placeholder: "linkedin.com/company/your-company" },
  { id: "whatsapp", label: "WhatsApp", icon: FaWhatsapp, placeholder: "wa.me/your-number" },
  { id: "telegram", label: "Telegram", icon: FaTelegram, placeholder: "t.me/yourname" },
  { id: "snapchat", label: "Snapchat", icon: FaSnapchat, placeholder: "snapchat.com/add/yourname" },
  { id: "discord", label: "Discord", icon: FaDiscord, placeholder: "discord.gg/your-invite" },
  { id: "twitch", label: "Twitch", icon: FaTwitch, placeholder: "twitch.tv/yourchannel" },
  { id: "reddit", label: "Reddit", icon: FaRedditAlien, placeholder: "reddit.com/user/yourname" },
  { id: "bluesky", label: "Bluesky", icon: FaBluesky, placeholder: "bsky.app/profile/yourname" },
];
export const SOCIAL_PLATFORM_BY_ID = new Map(SOCIAL_PLATFORMS.map((platform) => [platform.id, platform]));
export const CUSTOM_SOCIAL_ICON = FaGlobe;
export const SOCIAL_LINKS_QUERY_KEY = ["site-social-links"];
export const ADMIN_SOCIAL_LINKS_QUERY_KEY = ["admin-site-social-links"];
export const MAX_CUSTOM_SOCIAL_LINKS = 12;
export const MAX_SOCIAL_URL_LENGTH = 2048;
export const MAX_SOCIAL_LABEL_LENGTH = 40;

const hasControlCharacter = (value) => Array.from(value).some((char) => {
  const code = char.charCodeAt(0);
  return code < 32 || code === 127;
});

// Defense in depth for links returned from the API as well as form inputs.
// Omitted schemes are treated as HTTPS, never as JavaScript or relative URLs.
export const normalizeSocialUrl = (value) => {
  if (typeof value !== "string") return null;
  const input = value.trim();
  if (!input || input.length > MAX_SOCIAL_URL_LENGTH || /[\s\\]/.test(input) || hasControlCharacter(input)) return null;
  let candidate = input;
  if (!/^https?:\/\//i.test(input)) {
    if (/^[a-z][a-z\d+.-]*:/i.test(input) || input.startsWith("//")) return null;
    candidate = `https://${input}`;
  }
  try {
    const url = new URL(candidate);
    const host = url.hostname;
    if (!["http:", "https:"].includes(url.protocol) || url.username || url.password ||
        !host.includes(".") || host.split(".").some((part) => !part) || url.href.length > MAX_SOCIAL_URL_LENGTH) return null;
    return url.href;
  } catch {
    return null;
  }
};

export const validCustomSocialLabel = (value) => {
  if (typeof value !== "string") return false;
  const label = value.trim();
  return !!label && label.length <= MAX_SOCIAL_LABEL_LENGTH && !hasControlCharacter(label);
};

export const visibleSocialLinks = (input) => {
  if (!Array.isArray(input)) return [];
  const seen = new Set();
  return input.slice(0, 32).flatMap((link) => {
    if (!link || typeof link !== "object") return [];
    const url = normalizeSocialUrl(link.url);
    if (!url) return [];
    if (link.platform === "custom") {
      if (!validCustomSocialLabel(link.label)) return [];
      return [{ platform: "custom", label: link.label.trim(), url, icon: CUSTOM_SOCIAL_ICON }];
    }
    const platform = SOCIAL_PLATFORM_BY_ID.get(link.platform);
    if (!platform || seen.has(platform.id)) return [];
    seen.add(platform.id);
    return [{ platform: platform.id, label: platform.label, url, icon: platform.icon }];
  });
};

export const isValidSocialLinksResponse = (data) => !!data?.success && Array.isArray(data.links) &&
  Number.isSafeInteger(data.revision) && data.revision >= 0 &&
  visibleSocialLinks(data.links).length === data.links.length &&
  data.links.filter((link) => link.platform === "custom").length <= MAX_CUSTOM_SOCIAL_LINKS;

const apiBase = import.meta.env.VITE_BASE_URL;
// The public API may need time to wake from a cold start. The footer itself
// renders immediately, independently of this request.
const publicApi = axios.create({ baseURL: apiBase, timeout: 20000 });
export const fetchSocialLinks = async ({ signal } = {}) => {
  if (!apiBase) throw new Error("The site API is not configured.");
  const { data } = await publicApi.get("/social-links", { signal });
  if (!isValidSocialLinksResponse(data)) {
    // Never initialize an editor that would silently drop malformed or unknown
    // saved entries when it submits the replacement list.
    throw new Error("The social links response was not valid.");
  }
  return data;
};
