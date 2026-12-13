"use client";

import { useEffect, useState } from "react";

/**
 * Installable web app support (D-055): registers the privacy-limited service worker (/sw.js) and shows a subtle,
 * dismissible "Install SamIAm" hint. Dismissal is remembered in this browser only (localStorage flag, no personal data).
 */

const DISMISS_KEY = "samiam-install-dismissed";

interface BeforeInstallPromptEvent extends Event {
  prompt: () => Promise<void>;
  userChoice: Promise<{ outcome: "accepted" | "dismissed" }>;
}

function wasDismissed(): boolean {
  try {
    return localStorage.getItem(DISMISS_KEY) === "1";
  } catch {
    return false;
  }
}

function rememberDismissed() {
  try {
    localStorage.setItem(DISMISS_KEY, "1");
  } catch {
    // Storage blocked: the hint simply comes back next visit.
  }
}

function isStandalone(): boolean {
  return window.matchMedia("(display-mode: standalone)").matches || (navigator as Navigator & { standalone?: boolean }).standalone === true;
}

function isIosSafari(): boolean {
  const ua = navigator.userAgent;
  const ios = /iPhone|iPad|iPod/.test(ua) || (navigator.platform === "MacIntel" && navigator.maxTouchPoints > 1);
  // Other iOS browsers (Chrome, Firefox, Edge) can't add to the home screen themselves; only Safari can.
  return ios && /Safari/.test(ua) && !/CriOS|FxiOS|EdgiOS|OPiOS/.test(ua);
}

export function PwaSupport() {
  const [deferred, setDeferred] = useState<BeforeInstallPromptEvent | null>(null);
  const [mode, setMode] = useState<"hidden" | "install" | "ios">("hidden");

  useEffect(() => {
    if ("serviceWorker" in navigator && (window.isSecureContext || location.hostname === "localhost")) {
      const register = () => navigator.serviceWorker.register("/sw.js", { scope: "/", updateViaCache: "none" }).catch(() => undefined);
      if (document.readyState === "complete") register();
      else window.addEventListener("load", register, { once: true });
    }

    if (isStandalone() || wasDismissed()) return;

    const onPrompt = (event: Event) => {
      event.preventDefault();
      if (wasDismissed()) return;
      setDeferred(event as BeforeInstallPromptEvent);
      setMode("install");
    };
    const onInstalled = () => {
      rememberDismissed();
      setMode("hidden");
    };
    window.addEventListener("beforeinstallprompt", onPrompt);
    window.addEventListener("appinstalled", onInstalled);
    if (isIosSafari()) setMode("ios");
    return () => {
      window.removeEventListener("beforeinstallprompt", onPrompt);
      window.removeEventListener("appinstalled", onInstalled);
    };
  }, []);

  if (mode === "hidden") return null;

  const dismiss = () => {
    rememberDismissed();
    setMode("hidden");
  };

  const install = async () => {
    if (!deferred) return;
    try {
      await deferred.prompt();
      await deferred.userChoice;
    } catch {
      // The browser refused or the prompt was already used.
    }
    setDeferred(null);
    rememberDismissed();
    setMode("hidden");
  };

  return (
    <div
      role="region"
      aria-label="Install SamIAm"
      data-testid="install-prompt"
      className="fixed inset-x-3 bottom-3 z-40 mx-auto flex max-w-md items-center gap-3 rounded-2xl border border-line bg-white/95 px-4 py-3 text-sm shadow-lg backdrop-blur sm:inset-x-auto sm:right-4"
      style={{ marginBottom: "env(safe-area-inset-bottom)" }}
    >
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img src="/icons/icon-192.png" alt="" width={36} height={36} className="h-9 w-9 shrink-0 rounded-lg border border-line" />
      <div className="flex-1">
        {mode === "install" ? (
          <p>
            <span className="font-medium">Install SamIAm</span> <span className="text-muted">on this device for quick access.</span>
          </p>
        ) : (
          <p>
            <span className="font-medium">Add SamIAm to your Home Screen:</span>{" "}
            <span className="text-muted">tap Share, then &quot;Add to Home Screen&quot;.</span>
          </p>
        )}
      </div>
      {mode === "install" && (
        <button type="button" onClick={install} className="rounded-full bg-ink px-3 py-1.5 text-paper hover:bg-accent">
          Install
        </button>
      )}
      <button type="button" onClick={dismiss} className="rounded-full px-2 py-1.5 text-muted hover:text-ink">
        Not now
      </button>
    </div>
  );
}
