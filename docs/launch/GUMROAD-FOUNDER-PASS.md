# Gumroad listing draft: SamIAm Founding Member Pass (NOT created, NOT published)

*Prepared with AI assistance. Redemption is built and tested (Dec 12, 2026). This listing is still NOT created: it waits for D's yes, the steps under "Before it goes live", and the migration + env vars below.*

## Offer (must match `apps/web/src/lib/founder.ts`)
- **Price:** $59, one payment. No subscription, no auto-renewal.
- **What it is:** 12 months of SamIAm Plus (150 AI replies a day, 1,500 characters of AI voice read-aloud a day, everything in Free), starting the day you redeem your license key. The license key can be redeemed once, on one SamIAm account.
- **Seats:** 100, ever. Turn on Gumroad's product limit of 100 so the cap is real.
- **Refunds:** full refund within 30 days of purchase for any reason; full refund for everyone if redemption is not available by the date below. Set Gumroad's refund policy to 30 days.
- **Gumroad settings:** product type digital/license; **enable license keys** (one per sale); no Discover listing (Discover takes 30% instead of 10% + $0.50); minimum price $59, no pay-what-you-want.
- **Net per pass after Gumroad:** $59 − 10% − $0.50 = **$52.60**. Worst-case cost to deliver 12 months of Plus is about $51.60; expected about $16.

## Listing text

**Title:** SamIAm Founding Member Pass: 12 months of Plus

**Short description:** Help us open SamIAm and get 12 months of the Plus plan for $59 (about half the usual $119.88). One payment, no renewal. Limited to 100 passes.

**Body:**
SamIAm is an AI character app: you design a character with its own personality, voice and memory, then talk with it. Every character is clearly labeled as AI. No real person's face or voice is used without their documented consent. It is built under The Humility Code (https://davidmanagement.github.io/humility-code/).

**Where things stand today (December 2026):** the app is live and free to use at https://samiam-gamma.vercel.app. Paid plans are not open yet, which is what this pass is for. You are paying in advance to help us launch them.

**What you get:** 12 months of the Plus plan: 150 AI replies a day and AI voice read-aloud (1,500 characters a day), plus everything in Free. Your 12 months start when you redeem the license key you receive with your purchase, in Settings on SamIAm. After 12 months your account returns to the Free plan unless you choose to subscribe. Nothing renews automatically.

**What you should know:**
- This is an early product made by a very small team. Characters are AI and can be wrong; they are not professional advice or a crisis service.
- Adults 18 and over only.
- Plan allowances may change for new subscribers; yours will not get worse during your 12 months.
- Refunds: ask within 30 days for a full refund. If we cannot open redemption by **[DATE: set when redemption is live; not more than 21 days after listing]**, every buyer gets a full refund.
- Only 100 passes will be sold. The counter on this page is Gumroad's real count.
- Prepared with AI assistance.

**Receipt / delivery message:** "Thank you! Your license key is below. Sign in at https://samiam-gamma.vercel.app, open Settings, choose Redeem a pass, and paste the key. Questions or refunds: [support email, to be set by D]."

## How redemption works (built, tested, live in the app once configured)
- **Where:** Settings > Founding Member Pass (only shown when `GUMROAD_FOUNDER_PRODUCT_ID` and `SUPABASE_SERVICE_ROLE_KEY` are set). The user pastes the key from their receipt.
- **Verification:** server calls `POST https://api.gumroad.com/v2/licenses/verify` (form fields `product_id`, `license_key`, `increment_uses_count=false`), checked against Gumroad's current docs on Dec 12, 2026. Wrong product, unknown key, refunded, charged-back or disputed purchases are rejected. Gumroad outage (5xx, 429, timeout) gives "try again later" and never revokes anyone.
- **Binding:** one key to one account, enforced in the database (`claim_founder_pass`, migration 0009). The same account can re-submit its own key harmlessly; another account gets "already redeemed". A buyer who already has an active paid plan is told to redeem later rather than lose the 12 months.
- **Entitlement:** a Plus subscription row (provider `gumroad`) that ends 12 calendar months after redemption. Both `current_plan()` (SQL) and `effectivePlanId` (TypeScript) ignore it after that date, so it expires even if no job runs. It never touches Stripe's portal or billing screens.
- **Refunds:** the key is re-checked with Gumroad at most once a day when the user is active; a refund or chargeback ends the pass. If you refund someone, expect Plus to end the next time they use the app.
- **Cost to us:** none beyond the Plus usage the pass buys.

## Setup for D (when you say yes) - about 10 minutes
1. In Supabase SQL editor run `database/migrations/0009_founder_pass.sql` (after 0007 and 0008). Safe to re-run.
2. Create the Gumroad product with the settings above. **Enable license keys** in the product's Content tab; Gumroad shows the product id in the license key section (or the product's API id). Do not create it until the steps here are done, so nobody pays before redemption works.
3. In Vercel set `GUMROAD_FOUNDER_PRODUCT_ID` (that id) and make sure `SUPABASE_SERVICE_ROLE_KEY` is set (server only). Redeploy.
4. Test once end to end with a real key: buy a pass yourself and refund it afterwards (or use a 100%-off discount code if Gumroad allows one for this product), redeem it in Settings, and confirm the Plan line says Plus.
5. Set the redemption date in the listing text above, and a support email (D's decision).
6. Set `NEXT_PUBLIC_FOUNDER_PASS_URL` in Vercel to the listing URL; the card then appears on /pricing.
7. Post about it only with D's approval of the exact text.
