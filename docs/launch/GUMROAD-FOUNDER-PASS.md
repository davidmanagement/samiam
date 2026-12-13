# Gumroad listing draft: SamIAm Founding Member Pass (NOT created, NOT published)

*Prepared with AI assistance. Do not create this listing until D says yes AND pass redemption is live (see "Before it goes live").*

## Offer (must match `apps/web/src/lib/founder.ts`)
- **Price:** $59, one payment. No subscription, no auto-renewal.
- **What it is:** 12 months of SamIAm Plus (150 AI replies a day, 1,500 characters of AI voice read-aloud a day, everything in Free), starting the day you redeem your license key.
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

## Before it goes live (my work, $0)
1. Build redemption: server verifies the key with Gumroad's license API (`POST https://api.gumroad.com/v2/licenses/verify`, product id from env), rejects refunded or charged-back keys, binds one key to one account, writes a Plus entitlement that **expires after 12 months** (needs a migration: expiry column, `current_plan()` ignoring expired rows, and a unit test). About one day. *(API behavior is from my memory of Gumroad's docs; I'll re-verify it against the live docs before building.)*
2. Set a support email (D's decision).
3. D reviews the finished listing page before it is published.
4. Set `NEXT_PUBLIC_FOUNDER_PASS_URL` in Vercel to the listing URL; the pass card then appears on /pricing.
5. Post about it only with D's approval of the exact text.
