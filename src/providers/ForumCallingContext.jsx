/* eslint-disable react-refresh/only-export-components */
import { createContext, useCallback, useContext, useEffect } from "react";
import { toast } from "react-toastify";
import useAuth from "../hooks/useAuth";
import useAxiosSecure from "../hooks/useAxiosSecure";
import useForumCalling from "../hooks/useForumCalling";
import ForumCallOverlay from "../components/common/ForumCallOverlay";
import { playCallRing } from "../utils/sound";

const emptyCalling = { call: null, incoming: null, start: () => {}, accept: () => {}, decline: () => {}, end: () => {} };
const ForumCallingContext = createContext(emptyCalling);
export const useCalling = () => useContext(ForumCallingContext);

function SignedInCalling({ children }) {
  const axiosSecure = useAxiosSecure();
  const onError = useCallback((message) => toast.error(message, { position: "bottom-left", autoClose: 5000, pauseOnHover: false }), []);
  const onNotice = useCallback((message) => toast.info(message, { position: "bottom-left", autoClose: 4000, pauseOnHover: false }), []);
  const calling = useForumCalling(axiosSecure, onError, onNotice);
  const { incoming, decline, end } = calling;
  const invitationId = incoming?.id;
  const invitationType = incoming?.callType;
  useEffect(() => {
    const signOut = () => { if (incoming) decline(); else end(); };
    window.addEventListener("academy:signing-out", signOut);
    return () => window.removeEventListener("academy:signing-out", signOut);
  }, [incoming, decline, end]);
  useEffect(() => {
    if (!invitationId) return undefined;
    const ring = () => playCallRing(invitationType);
    ring();
    const timer = setInterval(ring, 2200);
    return () => clearInterval(timer);
  }, [invitationId, invitationType]);
  const accept = () => {
    // Messenger may have an unrelated recording/camera preview open. Stop it
    // before requesting call media, without mounting Messenger just to answer.
    window.dispatchEvent(new Event("academy:accept-call"));
    calling.accept();
  };
  return (
    <ForumCallingContext.Provider value={calling}>
      {children}
      <ForumCallOverlay key={calling.call?.id || invitationId || "idle"} calling={calling} onAccept={accept} />
    </ForumCallingContext.Provider>
  );
}

export function ForumCallingProvider({ children }) {
  const { user } = useAuth();
  const identity = user?._id || user?.uid || user?.email || "";
  if (!identity) return <ForumCallingContext.Provider value={emptyCalling}>{children}</ForumCallingContext.Provider>;
  return <SignedInCalling key={String(identity)}>{children}</SignedInCalling>;
}
