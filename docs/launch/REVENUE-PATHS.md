# SamIAm revenue paths and $0 cost cover

*Prepared with AI assistance. Researched Dec 12, 2026 (ET). Nothing here was submitted, published, created or sent. "Official" = the vendor's own page; "secondary" = a third-party summary that should be re-checked on the vendor page before anyone relies on it. Where I could not verify something, it says so.*

**Situation:** the owner (D) has no spare cash. Fixed costs to turn on billing are about $25 up front (OpenAI $5 minimum, Vercel Pro $20/month). The rule we should hold: **no new fixed cost until money in hand covers it.**

## 1. Top 5 actions, ranked by money in hand fastest at $0

| # | Action | Cash effect | Earliest | D's yes/no |
| --- | --- | --- | --- | --- |
| 1 | **Founding Member Pass** on Gumroad: $59 once = 12 months of Plus, 100 seats, no auto-renew, 30-day refund (draft: `GUMROAD-FOUNDER-PASS.md`). Ten passes ($590 gross, about $526 after Gumroad's 10% + $0.50) cover Vercel Pro, OpenAI and the first months of AI for a year. | Real cash, but **no evidence anyone will buy**; we have no audience yet | Days after listing, **after** I build pass redemption (about a day of agent time, $0) so nobody pays for something we can't deliver | "Yes, build redemption and prepare the Gumroad listing for my review before it goes live." |
| 2 | **$0 AI replies for the beta**: point the AI at a free, no-training endpoint (Groq free tier) instead of buying OpenAI credits. Code support is done (`OPENAI_BASE_URL`, D-043). | Avoids the $5 | Same day as the key is set | "Yes, create a free Groq account and set the key in Vercel (never in chat)." Caveat below: I could not verify Groq's free tier allows commercial use. |
| 3 | **ElevenLabs Startup Grant**: 12 months, 33,000,000 characters (official page says "more than $5,500 in value"). Voice is our biggest per-user cost after AI replies. | Cost avoided, not cash. Replaces the $22/month Creator plan now and the $99/month Pro we'd need later | Decision within one week of applying (official) | "Yes, submit the drafted application from my business email." |
| 4 | **Microsoft for Startups** Azure credits: $200 for 90 days on sign-up, then $4,800 for 180 days after business verification (official FAQ). Usable for Azure OpenAI (needs a small adapter, about half a day) and hosting. | Cost avoided, up to $5,000 | Same day for the $200 | "Yes, create an Azure account under the LLC." It needs a payment method on file and converts to pay-as-you-go when credits end, so we set a budget alert. |
| 5 | **Cash-flow rule + Stripe activation**: approve "billing goes live only when pass sales or credits cover 3 months of fixed costs"; activate Stripe now (free) so checkout is ready. | Protects cash | Needs your business details and ID check | "Yes to the rule" and "yes, I'll activate Stripe when I have 10 minutes." |

Not in the top 5 because they are slower or conditional: Cloudflare for Startups $10,000 (only matters if we leave Vercel), AWS Activate Founders, Google for Startups (see §2).

## 2. Free credit and grant programs

| Program | Value | Eligibility (plain reading) | Needs | Fit for us | URL |
| --- | --- | --- | --- | --- | --- |
| **ElevenLabs Startup Grants** | 12 months, 33M characters (official) | Fewer than 25 employees, "full-time founders", real business model, valid business email, **not for children under 18**, no existing enterprise contract (the last three are from secondary sources; the official page lists no rules) | Online application describing startup, team, expected growth; answer within a week | **Good.** We are 18+, solo, already on ElevenLabs. Uncertain: "full-time founder" wording | https://elevenlabs.io/startup-grants |
| **Microsoft for Startups** | $200, then up to $4,800 more (official FAQ); investor-referred startups start at $100,000 | Software product you own, for-profit, no Series C+, not an agency/consultancy | Microsoft account, phone, registered startup name, address, **payment information**; no long form without a referral code | **Good if we adopt Azure OpenAI.** Note: credits expire (90 and 180 days) | https://learn.microsoft.com/en-us/startups/microsoft-for-startups/application and https://learn.microsoft.com/en-us/startups/microsoft-for-startups/program-faqs |
| **Cloudflare for Startups** | $10,000 for bootstrapped companies under $1M raised (secondary, dated Dec 3, 2026); Workers AI excluded | Self-funded OK | Application (I could not load Cloudflare's own page, the fetch got a 403) | **Only if we host on Cloudflare.** See §3 | https://www.cloudflare.com/forstartups/ |
| **AWS Activate Founders** | Starts at $1,000, up to $5,000 (official) | Pre-Series B, founded in last 10 years, **AWS account on a paid plan**, self-funded OK | AWS account with a card | Low: we use no AWS; credits could fund Bedrock models but need an adapter | https://aws.amazon.com/startups/credits |
| **Google for Startups Cloud (Start tier)** | Up to $2,000, valid one year (official); credits cover Gemini | Official page: "technology startup **planning to seek venture funding soon**", founded within 24 months, working MVP, clear business model | Application | **Only if D genuinely plans to raise venture funding.** Applying otherwise would misstate our plans, so I recommend not applying yet | https://cloud.google.com/startup/benefits |
| **OpenAI for Startups** | Credits not published | Credits come through partner VCs; nothing for solo founders without one (official page) | n/a | **No route today.** One secondary site mentions $500 bonus credits on a $500 top-up; I could not confirm it on OpenAI's page | https://openai.com/business/why-openai/startups/ |
| **Vercel for Startups** | Up to $30,000 on a one-year Enterprise contract | Approved startup partner, Series A or less, card on file (secondary summary of official terms) | Partner | **No.** Partner-gated | https://vercel.com/startups |
| **Vercel Open Source Program** | $3,600 over 3 years | Open-source project; credits only for the open-source work | Application | **No.** "Applications are currently closed" (official) and the credits can't fund a commercial service | https://vercel.com/open-source-program |
| **Supabase** | No standalone program. $300 via AWS Activate for VC-backed only (secondary) | VC-backed | n/a | **No.** Free plan stays | https://supabase.com/solutions/startups |
| **Stripe Atlas perks** | $2,500 Stripe credits, partner offers | Requires paying for Atlas to incorporate; D's LLC already exists | n/a | **No.** | https://stripe.com/atlas/perks |

## 3. Free hosting that allows commercial use (alternative to Vercel Pro $20/month)

Vercel's own terms: Hobby "shall only [be used] for your personal or non-commercial use" (https://vercel.com/legal/terms), so we must not charge on Hobby. Our app is Next.js 15.5 (App Router, middleware, Supabase over HTTPS, Node crypto in a few files).

| Option | Commercial at $0? | Fit and risk | Migration effort |
| --- | --- | --- | --- |
| **Stay on Vercel, pay Pro $20/month once pass money arrives** | Yes, on Pro | Zero risk, no migration. $20 is two Plus subscriptions | None |
| **Cloudflare Workers (free plan)** | Cloudflare's docs show a Free plan with 100,000 requests a day; a search of Cloudflare's general terms found no non-commercial restriction, but I did not read them in full, so treat as **unverified** | **10 ms CPU time per request on Free.** Waiting on Supabase or the AI provider doesn't count, but page rendering plus auth checks can. Cloudflare's own doc says auth and server rendering "typically use 10-20 ms". Cloudflare now recommends **vinext**, which it labels **beta**. Real risk of Error 1102 under load | Medium: add vinext, test every route, move env vars, reconnect domain and Stripe webhook. About 1–2 days agent time, plus D creating a Cloudflare account |
| **Netlify Free** | Yes, Netlify's announcement says free plans may host commercial projects (secondary quote; I did not open the page itself) | Credit-based: 300 credits a month, a production deploy costs 15, bandwidth 20 per GB. When credits run out the site is paused until the cycle resets (secondary). Fine for tiny traffic, a danger at launch day | Low to medium: Next.js is supported; about half a day |
| **Oracle Cloud Always Free VM** | Yes (Always Free has no time limit, official) | We would run Next.js ourselves: updates, TLS, uptime, security, all ours. Poor fit for "bank-level" security with no operator | High, ongoing |

**Recommendation:** don't migrate. Migration costs more compute than $20/month, and every free option adds an outage risk exactly when customers arrive. Pay Vercel Pro from the first pass revenue. Revisit Cloudflare only if we win its $10,000 credit and hosting costs grow.

## 4. Pre-revenue cash paths

**Founding Member Pass (Gumroad, already set up).** Gumroad charges 10% + $0.50 on direct sales, 30% via Discover, and is the merchant of record (handles sales tax) (official: https://gumroad.com/pricing). Payhip's free plan has no monthly fee and a 5% transaction fee (official: https://payhip.com/pricing). Gumroad "pre-orders" reportedly authorize the card but charge on release date (secondary: finanstry.com; I could not confirm on Gumroad's help page), so cash only arrives on release. A normal product (the pass as a license key) pays out after the sale, which is why the draft uses that.

**Is it honest and legal?** Yes if we do these things; this is general information, not legal advice:
- Say plainly what is bought, what exists today, and when. Paid plans are not open yet; the free product works today.
- Deliver what we promise. If we can't deliver by the date shown, refund everyone (the FTC enforces against deceptive AI and sales claims, see https://www.hklaw.com/en/insights/publications/2026/08/operation-ai-comply-2-years-later-continued-enforcement; the FTC's Mail, Internet or Telephone Order Merchandise Rule requires prompt shipping or an option to cancel for goods ordered online, and I could not confirm that it covers digital passes, so we follow its spirit).
- No fake scarcity: 100 seats is a real cap; no countdown timers.
- Define terms: no "lifetime". Twelve months of Plus, no auto-renewal, so no negative-option billing.
- Don't take the pass until redemption exists.
- The unit economics hold: worst-case delivery cost of 12 months of Plus is about $51.60 (AI cap $2.50 + voice $1.80 a month) against $52.60 net per pass. Expected cost is about $16. A unit test enforces this.

**AI providers with a free allowance that don't train on user data.**
- **Google Gemini free tier: no.** Google's terms say unpaid quota content is used to improve products and may be read by human reviewers (official: https://ai.google.dev/gemini-api/terms). Already rejected.
- **OpenAI API: doesn't train on API inputs or outputs by default** (official: https://help.openai.com/en/articles/5722486-how-your-data-is-used-to-improve-model-performance). No free allowance; $5 minimum prepay.
- **Groq free tier (verdict, read Dec 12, 2026):**
  - *No training on our data: supported.* Services Agreement §4.2: "Groq does not access, use, store, or retain Inputs or Outputs except as necessary to provide the Cloud Services, in accordance with the Customer's permission or instruction, comply with applicable law, ensure the reliable operation of the Cloud Services, or confirm Customer's compliance with the AUP." §8.1: "Customer retains all Intellectual Property Rights in Customer Data (including in Inputs and Outputs)". Your Data page: "By default, Groq does not retain customer data for inference requests"; logs only for troubleshooting or abuse, "retained for up to 30 days"; zero data retention can be switched on for any customer. Sources: https://console.groq.com/docs/legal/services-agreement and https://console.groq.com/docs/your-data. Caveat: none of this text is specific to the free tier; it appears to apply to all accounts.
  - *Commercial use of the free tier: not stated either way.* Nothing in the Services Agreement bans commercial use of free usage. §3.1 grants the right "to make the Cloud Services and AI Model Services available to End Users through your Customer Applications", and §5.1 says "Certain Cloud Services and AI Model Services may be designated as fee-free ... based on usage limits". The "personal, non-commercial use only" language is in the Website terms (https://groq.com/terms-of-use), which cover groq.com, not the API. Free usage carries a liability cap of $5,000 (§14.2) and rate limits, and each model's own license terms (AI Model Terms) also apply. The Acceptable Use & Responsible AI Policy (https://console.groq.com/docs/legal/ai-policy) matters for an AI companion app and I have not reviewed it. **Verdict: no training on our data, yes; commercial use is probably fine but unconfirmed. Ask Groq support in writing (D's call) or read the AUP before relying on it for paying users.**
- **Azure OpenAI via Microsoft credits:** Microsoft states prompts and completions are not used to train models (official: https://learn.microsoft.com/en-us/azure/ai-foundry/responsible-ai/openai/data-privacy). Needs an adapter (different URL and auth header).
- **Cloudflare Workers AI:** 10,000 free neurons a day (official), but incoming-startup credits exclude it, and I did not verify its data terms.

## 5. Monetization angles, ranked

Scale: Revenue potential H/M/L. Time to first $ is from a yes. D time: 0 = a yes/no only.

| Rank | Angle | Revenue | First $ | D time | Notes and Humility Code flags |
| --- | --- | --- | --- | --- | --- |
| 1 | **Founding Pass** (cash up front) | L ($6K max at 100 seats) | Days | 0 | See §4. Needs redemption built first |
| 2 | **Annual plans** (e.g. Plus $99/yr, about 17% off monthly) | M | Weeks (needs Stripe live) | 0 | Brings cash forward; Character.AI sells $94.99/yr and Replika $49.99–$69.99/yr (secondary: everysignal.com, elizareport.com). Clear renewal reminders, no pre-checked boxes |
| 3 | **Creator digital twins** ("an AI version of you" for coaches, creators, experts) | **H** | 6–10 weeks | Low | Delphi charges creators $99 and $349 a month (secondary: davidriha.com) and our consent-verified face/voice is a real differentiator, and D's own welcome video is a live demo. Needs identity and consent verification, clear AI labels, and a block on anyone cloning a person without proof. Outreach to creators needs D's approval of the list |
| 4 | **B2B practice/roleplay** (sales and customer-service training, onboarding) | H | 3–6 months | Medium (sales calls) | Hyperbound raised a $15M Series A and Second Nature a $22M Series B (official press pages), pricing is "contact us". Long sales cycle. Not industrial/millwright. Strongest path to $100M of the list, but slow |
| 5 | **Voice packs / top-up credits** (extra read-aloud, premium stock voices) | M | Weeks | 0 | High margin if prices are 3x cost. Pure usage-based, no dependence tricks |
| 6 | **Consumer subscriptions** (Free/Plus/Pro, built) | M | Weeks | 0 | The base. Market is crowded: AI companion apps took about $120M in 2025 on mobile, $1.18 per download, and the top 10% of apps earn 89% (Appfigures via TechCrunch, Aug 12, 2025). Character.AI filed Chapter 11 on Oct 12, 2026, with compute costs above revenue (secondary: everysignal.com). Lesson: cap costs per user, as we do |
| 7 | **Gift subscriptions / gift passes** | L–M | Weeks | 0 | Cheap to add after Stripe is live; December gifting window is mostly gone |
| 8 | **API / white-label** | M | 3+ months | Medium | Developers and agencies embed our consent-first characters. Needs docs and abuse controls |
| 9 | **Creator marketplace with revenue share** | H later | 6+ months | Medium | Needs Stripe Connect, payouts, moderation, tax handling. Premature until there are creators |
| 10 | **Referral program** (a free month for both) | L | Weeks | 0 | Honest if the reward is real and disclosed |
| 11 | Education for under-18s | – | – | – | **Reject for now**: minors need verified-age and parental-consent systems |
| 12 | Ads inside chats, selling data | – | – | – | **Reject.** Ads inside a conversation with an "AI friend" exploit trust; Character.AI's ad model is the cautionary example |
| 13 | Paywalled affection, guilt notifications ("she misses you"), streak pressure | – | – | – | **Reject.** Emotional-dependence exploitation |
| 14 | Adult/erotic tier | – | – | – | **Reject for now.** Highest-earning category, but needs real age verification, and legal exposure is the largest on the list |

**Regulatory note (affects every consumer angle).** California SB 243 (in force since Jan 1, 2026) and New York's AI companion law (since Nov 5, 2025; penalties up to $15,000 a day, enforced by the Attorney General) require clear AI disclosure, a suicide and self-harm protocol that refers people to crisis services, and, for known minors, three-hour break reminders. California also requires **publishing the safety protocol on the website** (sources: https://www.ashurstperkinscoie.com/en/insights/california-companion-chatbot-law-now-in-effect/, https://www.fenwick.com/insights/publications/new-yorks-ai-companion-safeguard-law-takes-effect). SamIAm already has a crisis banner and 988 text and is 18+, but **has no public safety-protocol page and no periodic "this is an AI" reminder**. I recommend building both before any marketing push (about half a day), and having a lawyer confirm whether SamIAm is a covered "companion chatbot". This is a legal-exposure item, so it is D's call.

## 6. Marketing review

**Is it marketed right? Not yet.**
1. **The lead message is a constraint, not a reason to try.** "Honestly made, always labeled AI" builds trust but doesn't say why anyone should open the app. It sits in the most crowded category (337 revenue-making companion apps by mid-2025, per Appfigures). Keep honesty as the proof point; lead with an outcome.
2. **Best audience path, in order:** (a) adults who want a **practice partner** (interviews, languages, hard conversations) or a **story character**: low regulatory risk, clear use; (b) **creators and experts** who want an AI version of themselves, the highest-paying and least crowded; (c) businesses later. The landing copy is now changed to say this (§7).
3. **Our unfair advantage is the founder story.** One person, an AI avatar and voice used with his permission, a published constitution. The welcome video already proves it. Use it in every launch post.
4. **Conversion gaps:** no way to try a character before signing up; no annual plan; no shareable public character page (the free growth loop); no use-case landing pages for search ("AI interview practice partner"). I did not build these; each is a roadmap item and I'd choose them in that order after redemption.
5. **Drafts in docs/launch/** are honest and follow the Code. Change: the X post and Product Hunt text should name the audience ("practice conversations and story characters") in the first line, and mention the founding pass only after redemption works.
6. **Not changed:** no fake testimonials, no urgency, no claims of user counts. We have none yet.

## 7. What I changed in the repo
- Landing page "Built for people first": clearer audience copy (practice partners; creators' AI versions with documented consent).
- /pricing: optional Founding Member Pass card, **hidden** until `NEXT_PUBLIC_FOUNDER_PASS_URL` is set (D-042).
- AI provider: optional `OPENAI_BASE_URL` (https only) so a free OpenAI-compatible endpoint can be used (D-043).
- Docs: this file, `GUMROAD-FOUNDER-PASS.md`, `APPLICATIONS-DRAFT.md`, decisions D-042 to D-044.

## 8. Open uncertainties
- Whether anyone will buy the pass: no evidence yet.
- Groq free-tier commercial use (see verdict in section 4); Cloudflare terms; Gumroad pre-order mechanics; Netlify page itself; the FTC rule's reach to digital passes.
- Whether ElevenLabs treats a part-time founder as eligible.
- All third-party "secondary" numbers should be re-read on the vendor page before applying.
