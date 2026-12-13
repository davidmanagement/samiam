import type { Metadata } from "next";
import Link from "next/link";
import { Prose, SiteShell } from "@/components/site-shell";
import { getCurrentContext } from "@/lib/server/session";
import { CONTACT_EMAIL } from "@/lib/site";

export const metadata: Metadata = {
  title: "Safety",
  description: "How SamIAm handles crisis messages, keeps the service for adults, tells you it's AI, and works to prevent harm, and where those protections have limits.",
  alternates: { canonical: "/safety" },
};

const UPDATED = "December 13, 2026";

export default async function SafetyPage() {
  const ctx = await getCurrentContext();
  return (
    <SiteShell signedIn={Boolean(ctx)}>
      <Prose>
        <h1 className="font-display text-5xl tracking-tight">Safety</h1>
        <p className="text-sm text-muted">Last updated {UPDATED}</p>
        <p>
          SamIAm lets you talk with AI characters. Conversations can be personal, so this page says plainly what we do to keep people safe, and what we can&apos;t
          promise. It is our companion-chatbot safety protocol, written to meet the transparency and safety rules in laws such as California&apos;s SB 243 and New
          York&apos;s AI companion law. It is not legal advice.
        </p>

        <h2>You are talking to an AI</h2>
        <ul>
          <li>Every character carries an &quot;AI&quot; label in the chat header and on each of its messages.</li>
          <li>A character will say it is an AI whenever you ask, and it can&apos;t be told to hide that. Replies that claim to be human are blocked automatically.</li>
          <li>When you open a chat you see a reminder that you&apos;re talking with an AI, not a human. While a chat stays open, the reminder comes back at least every three hours (about every two hours and fifty minutes), and when you return to the tab. You can dismiss it each time.</li>
          <li>Voices you hear are AI-generated and labeled that way.</li>
          <li>Characters can be wrong, make things up, and are not a doctor, lawyer, therapist or any other professional. SamIAm is not a crisis or emergency service.</li>
        </ul>

        <h2>If you may be thinking about hurting yourself</h2>
        <ul>
          <li>If a message you send suggests suicide or self-harm, SamIAm never blocks or scolds you. We show a message with <strong>call or text 988</strong> (the Suicide &amp; Crisis Lifeline in the US) and tell you to contact local emergency services elsewhere.</li>
          <li>The character is told to step out of role-play, to respond with care, to remind you it is an AI, and to encourage you to reach a real person through those resources.</li>
          <li>We don&apos;t build memories from those messages.</li>
          <li>We keep anonymous counts of how often these crisis resources are shown, per day only, for reporting that laws such as California&apos;s SB 243 require. These counts contain no account, no message and nothing that links them to you.</li>
          <li>Characters and replies that encourage suicide or self-harm, or explain how to do it, are blocked, both when a character is created and while it talks.</li>
        </ul>
        <p>
          <strong>Limits:</strong> detection is automatic, pattern-based and works in English only. It can miss things people say, and it can react to messages that aren&apos;t
          about self-harm. It is a safety net, not a substitute for a person. If you are in danger, call your local emergency number. In the US you can call or text 988 at any time.
        </p>

        <h2>Adults only (18+)</h2>
        <ul>
          <li>You must confirm you are 18 or older to create an account, and our <Link href="/terms">Terms</Link> require it.</li>
          <li><strong>Companion chatbots, including SamIAm, may not be suitable for some minors.</strong> That is why SamIAm is for adults.</li>
          <li>If someone tells a character they are under 18, the character stops, says SamIAm is for adults, suggests talking with a trusted adult, and does not flirt or role-play romance. We also don&apos;t save memories from that message.</li>
          <li>Characters and stories that put anyone under 18 in romantic or sexual situations are blocked, and so are attempts to get a young person to keep secrets from a parent or guardian. Sexual and explicit content is not supported for anyone.</li>
          <li>We don&apos;t knowingly keep information from anyone under 18. If we learn an account belongs to someone under 18, we close it and delete the data (see <Link href="/privacy">Privacy</Link>).</li>
        </ul>
        <p>
          <strong>Limits:</strong> we don&apos;t check government ID, so a person can still tick the box untruthfully. We do not claim to know every user&apos;s age. If you are a parent
          or guardian and think a minor is using SamIAm, please <Link href="/contact">contact us</Link>.
        </p>

        <h2>How we work to prevent harm</h2>
        <ul>
          <li><strong>Checks at three points:</strong> when a character is saved, when you send a message, and while a reply is being written. Blocked topics include sexual content involving minors, hateful content, instructions for weapons, explosives or illegal drugs, and encouragement of self-harm.</li>
          <li><strong>No real people.</strong> Characters can&apos;t impersonate real people, and a real person&apos;s face or voice is used only with their documented consent. The founder&apos;s cloned voice can&apos;t be made to say words you type.</li>
          <li><strong>Privacy.</strong> You can see and delete everything a character remembers, download your data, or delete your account in Settings. Chat asks you not to share email addresses, phone numbers or ID numbers. See <Link href="/security">Security</Link>.</li>
          <li><strong>No manipulation by design.</strong> We don&apos;t use ads in conversations, guilt messages (&quot;she misses you&quot;), or pressure to keep you chatting. You choose your own daily message limit in Settings.</li>
        </ul>
        <p>
          <strong>Limits:</strong> our checks are automatic and imperfect. They look for known patterns, mainly in English, and AI models can still produce something wrong, upsetting or unsafe.
          When that happens, please tell us.
        </p>

        <h2>Tell us about a problem</h2>
        <p>
          If a character said something unsafe, or you are worried about someone&apos;s use of SamIAm, use our <Link href="/contact">Contact page</Link>
          {CONTACT_EMAIL ? (
            <>
              {" "}
              or email <a href={"mailto:" + CONTACT_EMAIL}>{CONTACT_EMAIL}</a>
            </>
          ) : null}
          . Please don&apos;t post conversation content in public issues. We review safety reports and use them to improve these protections.
        </p>
        <p className="text-sm text-muted">
          SamIAm is built under <a href="https://davidmanagement.github.io/humility-code/">The Humility Code</a>: admit limits, refuse deception, protect people. Prepared with AI assistance.
        </p>
      </Prose>
    </SiteShell>
  );
}
