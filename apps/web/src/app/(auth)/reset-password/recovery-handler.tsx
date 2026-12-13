"use client";

import Link from "next/link";
import { useEffect, useState } from "react";

/**
 * Supabase's reset email lands here with the session in the URL fragment (#access_token=...), which only the browser can see.
 * We hand it to our own server once (so it lives in an httpOnly cookie, not in page scripts) and wipe it from the address bar.
 */
export function RecoveryHandler() {
  const [failed, setFailed] = useState(false);
  useEffect(() => {
    const params = new URLSearchParams(window.location.hash.replace(/^#/, ""));
    const access = params.get("access_token");
    if (!access || params.get("type") !== "recovery") {
      setFailed(true);
      return;
    }
    history.replaceState(null, "", window.location.pathname);
    fetch("/auth/recovery", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ access_token: access, refresh_token: params.get("refresh_token") ?? undefined }),
    })
      .then((res) => (res.ok ? window.location.replace("/reset-password") : setFailed(true)))
      .catch(() => setFailed(true));
  }, []);
  if (!failed) return <p className="text-sm text-muted">One moment…</p>;
  return (
    <div className="space-y-4 text-sm">
      <p role="alert" className="rounded-xl bg-[#fdecea] px-4 py-3 text-[#8a1c12]">
        This reset link is invalid or has expired.
      </p>
      <Link href="/forgot-password" className="font-medium underline underline-offset-4">
        Send me a new link
      </Link>
    </div>
  );
}
