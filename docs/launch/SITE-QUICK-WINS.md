# SamIAm site: quick wins toward sign-ups and revenue

*Prepared with AI assistance, Dec 16, 2026. Audit of the live site https://samiam-gamma.vercel.app, the GitHub Pages mirror https://davidmanagement.github.io/samiam/, https://humilitycode.github.io/ and recent @SamHumilityCode video descriptions.*

## What the audit found
- **Live app works.** Home, /pricing, /signup, /login, /forgot-password, /terms, /privacy, /security, /safety, /contact, /creators, /investors, /sitemap.xml and /robots.txt all return 200. Pages load in about 0.1–0.3 s. Security headers (CSP, HSTS, frame deny) are in place.
- **Sign-up is the email capture.** Anyone can create a free account (18+). There is **no general waitlist or "notify me" page** (`/waitlist` is 404). The only waitlist is the creator program at `/creators`, which has working forms.
- **No Founding Pass on the site.** `/founding`, `/founders`, `/founder-pass` and `/pass` are 404. The pass card on /pricing appears only when `NEXT_PUBLIC_FOUNDER_PASS_URL` is set, and it isn't, because the Gumroad product isn't created yet (needs D's yes).
- **Trust and safety copy is good.** Principles on the home page, honest "what we don't have" on /security, a /safety page, and an /investors page with clear "not an offer" and "pre-revenue, $0" statements.
- **Stale mirror (fixed today).** The GitHub Pages copy still said "The app isn't open to the public yet" and sent every button to the source code on GitHub, so visitors from that address couldn't sign up.
- **No link from the Humility Code site.** https://humilitycode.github.io/ has no link to SamIAm, even though every video ends by sending viewers there.
- **YouTube descriptions name SamIAm but don't link it.** Recent descriptions say "Something new is coming: SamIAm." with no URL (for example Ep 3 `gwCsBe5LyaA` and its Shorts).
- **Old landing in README.** README still lists the GitHub Pages address as the "Landing page"; harmless, not changed.

## Top 5 free improvements

| # | Improvement | Effort | Impact | D decides? | Status |
| --- | --- | --- | --- | --- | --- |
| 1 | Fix the stale GitHub Pages mirror: buttons go to live sign-up, status line says "Early access · 18+ · Free plan, no card needed", footer links to the app, Safety, Contact and the Humility Code. | Small | Medium: stops losing visitors who arrive by the old address | No (link/copy correction) | **Done**, commit `f8f7b59`; GitHub Pages deploy succeeded and the live mirror shows the new text |
| 2 | Put the SamIAm link in YouTube descriptions, replacing "Something new is coming: SamIAm." with the description block in SUPPORTER-CTA.md. | Small | High: the audience is on YouTube, and today it has no way to reach the site | Yes: public change to published videos, and D approves CTA text | Not done |
| 3 | Add a small, low-key "SamIAm" link on humilitycode.github.io (for example in the footer: "An AI app built under this Code: SamIAm"). | Small | Medium–High: every video sends viewers to that site | Yes: the Code site says "not branding theater", so mixing in a product link is a positioning choice | Not done |
| 4 | Launch the $59 Founding Member Pass: create the Gumroad product, run migration 0009, set the two env vars, test redemption (steps in GUMROAD-FOUNDER-PASS.md). Then the pass card shows on /pricing and can get its own clear section. | About 10 min of D's time plus setup | High: first revenue path that doesn't need Stripe | Yes: D's approval, and D creates the product in his Gumroad account | Waiting on D |
| 5 | Add a "Paid plans open soon: tell me when" email capture on /pricing, so visitors who want Plus/Pro leave an email. | Medium: needs a database table (Supabase migration) and a form | Medium: builds a list of people ready to pay | Yes: needs a Supabase change, which is out of scope today; and whether to collect emails beyond sign-up | Not done |

Also worth considering later (lower priority): a plain "About / who is building this" page signed "Sam"; adding UTM tags (`?utm_source=youtube`) to video links so sign-ups can be traced to videos; a custom domain (see COMPANY-AND-DOMAIN-PLAN.md, costs money).

## Changes made
- `f8f7b59`: GitHub Pages mirror fix (apps/landing/src/app/page.tsx). Local lint, typecheck and unit tests (260) passed.
- Docs: this file and SUPPORTER-CTA.md, committed after the fix.
- No paid steps, no new accounts, no Supabase or Vercel env changes, nothing deleted.
