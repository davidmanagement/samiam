# Credit and grant applications: drafts (NONE submitted)

*Prepared with AI assistance. Each is ready for D's yes. Applications are submitted by D, or by CoS only after his explicit OK, from D's business email. Bracketed items come from the vault (entry "David (business)") or from D. Never paste passwords or ID numbers into chat.*

## Facts to reuse (verified in the repo and D's memory, Dec 12, 2026)
- **Company:** David Management and Consulting LLC; product **SamIAm**, live at https://samiam-gamma.vercel.app; code at https://github.com/davidmanagement/samiam (public).
- **Founder:** David Findley, sole founder. Team size 1. Funding raised: $0 (bootstrapped). Revenue: $0 (pre-revenue; paid plans built, not switched on).
- **Product:** users design AI characters (personality, look, voice, memory) and chat by text and read-aloud voice. 18+ only. Every character labeled AI. Crisis resources, memory view and delete, no real person's likeness or voice without documented consent. Founder's own authorized voice and avatar are used only in the welcome video.
- **Stack:** Next.js, Supabase (Postgres, auth), Vercel, ElevenLabs text-to-speech, OpenAI-compatible chat models.
- **Plans:** Free $0, Plus $9.99/month, Pro $24.99/month. Target: 3,000 paying users and about $66K a month by June 30, 2027.

## 1. ElevenLabs Startup Grant (recommended) — https://elevenlabs.io/startup-grants

I could not see the form fields (the application page loads empty without a browser), so these answers cover the usual questions.

**Describe your startup.** SamIAm lets adults create AI characters with their own personality, voice and memory, and talk with them by text and voice. Every character is clearly labeled as AI, and the product is built around consent, privacy and honesty (public principles: https://davidmanagement.github.io/humility-code/). The app is live today with sign-up, character creation, chat and ElevenLabs read-aloud.

**Team.** One founder, David Findley (USMC veteran, Michigan-licensed builder), with an AI-assisted development workflow. No employees. No outside funding.

**How will you use ElevenLabs?** Text to Speech (Flash v2.5) for in-chat read-aloud of AI replies, stock voices for characters, and later conversational voice agents. We cap usage per user per day by plan (300, 1,500 and 3,000 characters on Free, Plus and Pro) and cap our API key's monthly credits. We will never let users type text for a cloned voice: our founder's voice clone speaks only the welcome video and fixed preview lines.

**Expected usage.** At 3,000 paying users using about a fifth of their allowances, about 27M characters a month; the grant's 33M characters would cover roughly the first months of that scale, and until then covers free-plan and beta use. (Estimate from our plan limits, not measured.)

**Monetization.** Monthly subscriptions ($9.99 and $24.99), a founding-member prepaid pass, and later creator and business plans.

**Safeguards.** 18+ only, AI disclosure everywhere, no real person's voice without documented consent, no sexual content involving minors, crisis resource referral, user-visible memory with deletion. We are **not** building for children under 18.

**Honest eligibility notes for D:** we are under 25 employees, bootstrapped and not building for children. One uncertainty: secondary sources say the grant is for "full-time founders". If D's other work makes that untrue, the application must say so rather than imply otherwise.

## 2. Microsoft for Startups (Azure credits) — https://learn.microsoft.com/en-us/startups/microsoft-for-startups/application

No long form without an investor code. The steps, which only D can do (it needs his Microsoft account and a payment method):
1. Sign in with a Microsoft account. Choose **Continue without a code**.
2. Enter: startup name exactly as registered (**David Management and Consulting LLC**), industry (software, consumer AI), website https://samiam-gamma.vercel.app, address [vault], phone [D].
3. Create the Azure account ($200 credit for 90 days). After business verification Microsoft says an extra $4,800 for 180 days follows (official FAQ). Credits must be activated within 90 days of accepting the agreement.
4. Immediately set an Azure **budget alert** at $1 and keep the subscription on the Sponsorship offer, because it converts to pay-as-you-go when credits end or expire.

Then CoS builds a small Azure OpenAI adapter (about half a day). Caveat: I could not confirm which models Azure will let a new startup deploy, so that must be checked first.

## 3. Cloudflare for Startups (only if we move hosting) — https://www.cloudflare.com/forstartups/

I could not load the official page (403), so details come from a secondary summary dated Dec 3, 2026: bootstrapped startups under $1M raised can get $10,000 in credits for one year; Workers AI is excluded. Draft answers: company and product as above; funding raised $0; stage pre-revenue, live product; use case: host the web app on Workers. **Not recommended now** (see REVENUE-PATHS §3).

## 4. AWS Activate Founders — https://aws.amazon.com/startups/credits
Starts at $1,000 and can reach $5,000; needs an AWS account on a paid plan (card on file). We use nothing on AWS, so it only pays off if we adopt Bedrock models. Skip for now.

## 5. Google for Startups Cloud — https://cloud.google.com/startup/benefits
Official eligibility says "planning to seek venture funding soon". **Do not apply unless D really intends to raise venture funding**; answering yes otherwise would be inaccurate.
