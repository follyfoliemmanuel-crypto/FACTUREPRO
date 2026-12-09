"use client";
import * as React from "react";

/** Enregistre le Service Worker (Push + installabilité PWA) dès le chargement. */
export function PwaRegister() {
  React.useEffect(() => {
    if (typeof navigator === "undefined" || !("serviceWorker" in navigator)) return;
    if (window.location.protocol === "http:" && window.location.hostname !== "localhost" && window.location.hostname !== "127.0.0.1") {
      return; // Web Push et PWA exigent HTTPS
    }
    void navigator.serviceWorker.register("/sw.js").catch(() => {
      /* installation PWA indisponible : l'application reste utilisable */
    });
  }, []);
  return null;
}
