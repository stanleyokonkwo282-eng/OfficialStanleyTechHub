/* Browser push only; no offline cache, no authentication tokens, no media. */
self.addEventListener("push", (event) => {
  event.waitUntil((async () => {
    let data = {};
    try { data = event.data?.json() || {}; } catch { /* generic notice */ }
    const validId = /^[a-f0-9]{8}-[a-f0-9]{4}-4[a-f0-9]{3}-[89ab][a-f0-9]{3}-[a-f0-9]{12}$/i.test(data.id || "");
    const type = data.callType === "video" ? "video" : "voice";
    const active = data.kind === "incoming-call" && validId && Date.parse(data.expiresAt) > Date.now();
    // Every push must show a visible notification, including on WebKit.
    // Show it before doing any optional client messaging that could fail.
    // Push can be delayed or the caller can hang up before it arrives. Never
    // display names, SDP or a promise that the invitation is still available.
    await self.registration.showNotification(active ? `Incoming ${type} call` : "Academy call update", {
      body: active ? "Open Academy to answer. The invitation may have ended." : "Open Academy to check your call notifications.",
      icon: "/logo.png", badge: "/logo.png", tag: validId ? `academy-call-${data.id}` : "academy-call-update",
      data: { kind: "academy-call" },
    });
    try {
      const clients = await self.clients.matchAll({ type: "window", includeUncontrolled: true });
      clients.forEach((client) => client.postMessage({ kind: "academy-call-push" }));
    } catch { /* the visible system alert has already been shown */ }
  })());
});
self.addEventListener("notificationclick", (event) => {
  event.notification.close();
  event.waitUntil((async () => {
    const windows = await self.clients.matchAll({ type: "window", includeUncontrolled: true });
    if (windows.length) {
      const client = windows.find((item) => item.visibilityState === "visible") || windows[0];
      client.postMessage({ kind: "academy-call-push" });
      await client.focus();
    } else {
      await self.clients.openWindow("/dashboard/chat-forum");
    }
  })());
});
