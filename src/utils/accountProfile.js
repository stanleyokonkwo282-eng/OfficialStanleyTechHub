// Use the Firebase identity that initiated the request, rather than a React
// snapshot. These helpers also work with the old backend while the frontend is
// deployed first: the legacy URL accepts the same authenticated request.
const tokenHeaders = async (firebaseUser) => {
  if (!firebaseUser?.email || typeof firebaseUser.getIdToken !== "function") {
    throw new Error("A signed-in Firebase account is required.");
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

export async function registerGoogleAccount(http, baseUrl, firebaseUser) {
  const headers = await tokenHeaders(firebaseUser);
  return http.post(
    `${baseUrl}/users`,
    {
      email: firebaseUser.email,
      photoURL: firebaseUser.photoURL,
      name: firebaseUser.displayName,
    },
    { headers, timeout: 20000 }
  );
}
