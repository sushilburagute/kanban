"use client";

import { useEffect, useState } from "react";

export function ServiceWorkerRegistration() {
  const [waiting, setWaiting] = useState<ServiceWorker>();
  useEffect(() => {
    if (process.env.NODE_ENV !== "production" || !("serviceWorker" in navigator)) return;
    const sw = navigator.serviceWorker;
    let disposed = false;
    function watch(registration: ServiceWorkerRegistration) {
      function check() {
        if (!disposed && sw.controller && registration.waiting) setWaiting(registration.waiting);
      }
      function installing() {
        registration.installing?.addEventListener("statechange", check);
      }
      check();
      installing();
      registration.addEventListener("updatefound", installing);
    }
    void sw
      .register("/sw.js?v=" + process.env.NEXT_PUBLIC_SHELL_VERSION, { updateViaCache: "none" })
      .then(watch)
      .catch(() => {});
    // App Router links require a network RSC response. Use cached documents
    // for same-origin navigation when offline.
    function navigate(event: MouseEvent) {
      if (
        navigator.onLine ||
        !sw.controller ||
        event.defaultPrevented ||
        event.button !== 0 ||
        event.ctrlKey ||
        event.metaKey ||
        event.shiftKey ||
        event.altKey
      )
        return;
      const link = event.target instanceof Element && event.target.closest("a");
      if (!link || link.target || link.hasAttribute("download") || link.origin !== location.origin)
        return;
      event.preventDefault();
      event.stopPropagation();
      location.assign(link.href);
    }
    document.addEventListener("click", navigate, true);
    return () => {
      disposed = true;
      document.removeEventListener("click", navigate, true);
    };
  }, []);
  if (!waiting) return null;
  return (
    <aside className="fixed right-4 bottom-4 z-50 max-w-xs rounded-xl border bg-popover p-4 text-sm shadow-lg">
      <p>An update is ready. Finish saving your edits before reloading.</p>
      <div className="mt-3 flex gap-4">
        <button
          className="font-semibold underline"
          onClick={() => {
            navigator.serviceWorker.addEventListener("controllerchange", () => location.reload(), {
              once: true,
            });
            waiting.postMessage("ACTIVATE");
          }}
        >
          Update and reload
        </button>
        <button onClick={() => setWaiting(undefined)}>Later</button>
      </div>
    </aside>
  );
}
