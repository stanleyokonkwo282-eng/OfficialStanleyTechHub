import axios from "axios";

const ATTRIBUTION_STORAGE_KEY = "academy:teacher-referral-attribution:v1";
const VISITOR_STORAGE_KEY = "academy:teacher-referral-visitor:v1";
const activeRequests = new Map();

const storageGet = (key) => {
  try { return window.localStorage.getItem(key); } catch { return null; }
};
const storageSet = (key, value) => {
  try { window.localStorage.setItem(key, value); } catch { /* Storage is optional. */ }
};
const storageRemove = (key) => {
  try { window.localStorage.removeItem(key); } catch { /* Storage is optional. */ }
};

export function readReferralAttribution() {
  try {
    const saved = JSON.parse(storageGet(ATTRIBUTION_STORAGE_KEY) || "null");
    const expiresAt = Date.parse(saved?.expiresAt || "");
    if (!/^[a-f\d]{64}$/i.test(saved?.token || "") || !saved?.referralCode ||
        saved.referralCode.length > 64 || !Number.isFinite(expiresAt) || expiresAt <= Date.now()) {
      storageRemove(ATTRIBUTION_STORAGE_KEY);
      return null;
    }
    return saved;
  } catch {
    storageRemove(ATTRIBUTION_STORAGE_KEY);
    return null;
  }
}

export function getReferralAttributionToken() {
  return readReferralAttribution()?.token || "";
}

const getVisitorId = () => {
  const saved = storageGet(VISITOR_STORAGE_KEY);
  if (saved && /^[A-Za-z0-9_-]{8,128}$/.test(saved)) return saved;
  const generated = globalThis.crypto?.randomUUID?.() || `v-${Date.now().toString(36)}-${Math.random().toString(36).slice(2)}`;
  storageSet(VISITOR_STORAGE_KEY, generated);
  return generated;
};

export async function registerTeacherReferralVisit(rawCode, { recordVisit = false } = {}) {
  const referralCode = String(rawCode || "").trim().toUpperCase();
  if (!referralCode || referralCode.length > 64) return null;
  const current = readReferralAttribution();
  if (!recordVisit && current?.referralCode === referralCode) return current;
  if (activeRequests.has(referralCode)) return activeRequests.get(referralCode);

  const task = (async () => {
    const baseUrl = String(import.meta.env.VITE_BASE_URL || "").replace(/\/$/, "");
    if (!baseUrl) throw new Error("The Academy API is not configured.");
    const response = await axios.post(`${baseUrl}/referrals/visit`, {
      referralCode,
      visitorId: getVisitorId(),
    }, { timeout: 12000 });
    const data = response.data?.data;
    if (!response.data?.success || !data?.attributionToken || !data?.expiresAt) {
      throw new Error(response.data?.message || "Referral attribution could not be saved.");
    }
    const attribution = {
      referralCode: String(data.referralCode || referralCode).toUpperCase(),
      token: data.attributionToken,
      expiresAt: data.expiresAt,
    };
    storageSet(ATTRIBUTION_STORAGE_KEY, JSON.stringify(attribution));
    return attribution;
  })();

  activeRequests.set(referralCode, task);
  try { return await task; }
  finally { if (activeRequests.get(referralCode) === task) activeRequests.delete(referralCode); }
}
