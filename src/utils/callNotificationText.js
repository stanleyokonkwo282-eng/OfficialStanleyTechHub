export const formatCallDuration = (seconds) => {
  const total = Math.max(0, Math.floor(Number(seconds) || 0));
  const hours = Math.floor(total / 3600), minutes = Math.floor((total % 3600) / 60), remainder = total % 60;
  return hours ? `${hours}:${String(minutes).padStart(2, "0")}:${String(remainder).padStart(2, "0")}` : `${minutes}:${String(remainder).padStart(2, "0")}`;
};
export const callNotificationTitle = (item) => {
  const kind = item.type === "video" ? "video" : "voice";
  const peer = item.peer?.name || "Academy member";
  if (item.outcome === "missed") return `Missed ${kind} call from ${peer}`;
  if (item.outcome === "declined") return `${kind === "video" ? "Video" : "Voice"} call ${item.direction === "incoming" ? "from" : "to"} ${peer} was declined`;
  if (item.outcome === "not_answered") return `${kind === "video" ? "Video" : "Voice"} call to ${peer} was not answered`;
  return `Answered ${kind} call with ${peer}`;
};
export const callDurationText = (item) => {
  if (item.outcome !== "answered") return "";
  if (!item.connected) return "Answered; no connection (0:00)";
  return `Connected ${formatCallDuration(item.durationSeconds)}${item.durationEstimated ? " (estimated)" : ""}`;
};
