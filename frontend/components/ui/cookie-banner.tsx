"use client";
import { useSyncExternalStore } from "react";

const consentEvent = "verity-cookie-consent";
function subscribeToConsent(listener: () => void) {
  window.addEventListener("storage", listener);
  window.addEventListener(consentEvent, listener);
  return () => {
    window.removeEventListener("storage", listener);
    window.removeEventListener(consentEvent, listener);
  };
}
function needsConsent() {
  try { return !localStorage.getItem("cookie_consent"); }
  catch { return true; }
}

export default function CookieBanner() {
  const visible = useSyncExternalStore(subscribeToConsent, needsConsent, () => false);

  const handleAccept = () => {
    localStorage.setItem("cookie_consent", "true");
    window.dispatchEvent(new Event(consentEvent));
  };

  const handleReject = () => {
    localStorage.setItem("cookie_consent", "false");
    window.dispatchEvent(new Event(consentEvent));
  };

  if (!visible) return null;

  return (
    <div className="fixed bottom-4 left-1/2 -translate-x-1/2 z-50 w-full max-w-md bg-white shadow-lg rounded-lg border border-gray-200 p-4 flex flex-col md:flex-row items-center justify-between gap-4">
      <div className="text-sm text-gray-700">
        Utilizamos cookies para mejorar tu experiencia. Puedes aceptar o configurar tus preferencias.
      </div>
      <div className="flex gap-2">
        <button className="bg-blue-600 text-white px-4 py-2 rounded hover:bg-blue-700" onClick={handleAccept}>Aceptar</button>
        <button className="bg-gray-300 text-gray-700 px-4 py-2 rounded hover:bg-gray-400" onClick={handleReject}>Rechazar</button>
      </div>
    </div>
  );
}
