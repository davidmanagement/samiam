"use client";

import { useState } from "react";

const INPUT = "mt-2 block w-full rounded-xl border border-line bg-white px-4 py-3 text-base outline-none transition focus:border-accent focus:ring-4 focus:ring-accent-soft";

/**
 * "Request the deck" form. Nothing is sent to or stored on our servers: submitting opens the visitor's own
 * email app with a message to the support address, which the visitor reviews and sends. Works without JavaScript
 * through the plain mailto link underneath (the site's CSP does not allow mailto form actions).
 */
export function DeckRequestForm({ email }: { email: string }) {
  const [opened, setOpened] = useState(false);
  const plain = "mailto:" + email + "?subject=" + encodeURIComponent("SamIAm investor deck request");

  function onSubmit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const f = new FormData(e.currentTarget);
    const get = (k: string) => String(f.get(k) ?? "").trim();
    const body = ["Name: " + get("name"), "Email: " + get("email"), "Firm: " + (get("firm") || "-"), "", "Message:", get("message") || "I would like to request the SamIAm investor deck.", ""].join("\n");
    window.location.href = "mailto:" + email + "?subject=" + encodeURIComponent("SamIAm investor deck request" + (get("name") ? " from " + get("name") : "")) + "&body=" + encodeURIComponent(body);
    setOpened(true);
  }

  return (
    <div>
      <form onSubmit={onSubmit} className="space-y-4" data-testid="deck-request-form">
        <div className="grid gap-4 sm:grid-cols-2">
          <div>
            <label htmlFor="deck-name" className="block text-sm font-medium">Name</label>
            <input id="deck-name" name="name" autoComplete="name" required maxLength={120} className={INPUT} />
          </div>
          <div>
            <label htmlFor="deck-email" className="block text-sm font-medium">Email</label>
            <input id="deck-email" name="email" type="email" autoComplete="email" required maxLength={200} className={INPUT} />
          </div>
        </div>
        <div>
          <label htmlFor="deck-firm" className="block text-sm font-medium">Firm <span className="font-normal text-muted">(optional)</span></label>
          <input id="deck-firm" name="firm" autoComplete="organization" maxLength={160} className={INPUT} />
        </div>
        <div>
          <label htmlFor="deck-message" className="block text-sm font-medium">Message <span className="font-normal text-muted">(optional)</span></label>
          <textarea id="deck-message" name="message" rows={4} maxLength={3000} className={INPUT} />
        </div>
        <button type="submit" className="rounded-full bg-ink px-6 py-3 text-paper hover:bg-accent">Request the deck by email</button>
        {opened && (
          <p role="status" className="text-sm text-muted">
            Your email app should have opened with the request filled in. Nothing is sent until you press send there. If nothing opened, email{" "}
            <a className="underline underline-offset-4" href={plain}>{email}</a> with the subject &quot;SamIAm investor deck request&quot;.
          </p>
        )}
      </form>
      <p className="mt-4 text-sm text-muted">
        Prefer to write it yourself? Email <a className="underline underline-offset-4" href={plain} data-testid="deck-mailto">{email}</a> with the subject &quot;SamIAm investor deck request&quot;.
        This form doesn&apos;t store anything on our site; we only receive what you send from your email app.
      </p>
    </div>
  );
}
