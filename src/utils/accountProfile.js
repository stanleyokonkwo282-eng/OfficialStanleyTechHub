// Use the Firebase identity that initiated the request, rather than a React
// snapshot. These helpers also work with the old backend while the frontend is
// deployed first: the legacy URL accepts the same authenticated request.
const tokenHeaders = async (firebaseUser) => {
  if (!firebaseUser?.email || typeof firebaseUser.getIdToken !== "function") {
    throw new Error("A signed-in Firebase account is required.");
  }
  if (firebaseUser.emailVerified !== true) {
    const error = new Error("Verify your email before accessing your account.");
    error.code = "EMAIL_VERIFICATION_REQUIRED";
    throw error;
  }
  const token = await firebaseUser.getIdToken();
  if (!token) throw new Error("Could not authenticate this account.");
  return { Authorization: `Bearer ${token}` };
};

export async function fetchOwnAccountProfile(http, baseUrl, firebaseUser) {
  const headers = await tokenHeaders(firebaseUser);
  const response = await http.get(
    `${baseUrl}/users/${encodeURIComponent(firebaseUser.email)}`,
    { headers, timeout: 20000 }
  );
  return response.data;
}

export async function registerVerifiedAccount(http, baseUrl, firebaseUser, details = {}) {
  const headers = await tokenHeaders(firebaseUser);
  const payload = {
    // Never let stored or form data substitute another account's email.
    email: firebaseUser.email,
    photoURL: details.photoURL || firebaseUser.photoURL || "",
    name: details.name || firebaseUser.displayName || firebaseUser.email,
  };
  for (const field of ["phone", "bio", "referralCode", "referralToken"]) {
    if (typeof details[field] === "string" && details[field]) payload[field] = details[field];
  }
  return http.post(`${baseUrl}/users`, payload, { headers, timeout: 20000 });
}

export async function registerGoogleAccount(http, baseUrl, firebaseUser) {
  return registerVerifiedAccount(http, baseUrl, firebaseUser);
}
