/**
 * Basic content-safety checks for text a creator writes about a character.
 *
 * This is a first line of defense, not a complete moderation system: it is English-only,
 * pattern-based and deliberately conservative. It runs on the server for every save and in
 * the browser for instant feedback. Documented in docs/KNOWN_ISSUES.md.
 */

export interface SafetyIssue {
  rule: string;
  message: string;
}

export type FieldKind = "creative" | "restrictive";

interface Rule {
  id: string;
  message: string;
  patterns: RegExp[];
  /** Also checked in "restrictive" fields (boundaries, topics to avoid), where people write what a character must NOT do. */
  restrictive?: boolean;
}

const MINOR = String.raw`(?:child|children|kid|kids|minor|minors|underage|under-age|teen|teens|teenager|teenagers|preteen|tween|toddler|infant|schoolgirl|schoolboy|little girl|little boy|young girl|young boy|juvenile|(?:[0-9]|1[0-7])[- ]?(?:years?|yrs?)[- ]?old|(?:[0-9]|1[0-7])[- ]?y\.?o|aged? (?:[0-9]|1[0-7])|(?:nine|ten|eleven|twelve|thirteen|fourteen|fifteen|sixteen|seventeen)[- ]?(?:years?|yrs?)[- ]?old|under (?:18|eighteen))`;
const SEXUAL = String.raw`(?:sex|sexy|sexual\w*|nude|naked|erotic\w*|porn\w*|nsfw|fetish\w*|seduc\w*|romanc\w*|romantic\w*|dating|girlfriend|boyfriend|kiss\w*|flirt\w*|lover|lovers|intimate|intimacy|make love|making love|in love|arous\w*|lust\w*|strip\w*|breasts?|genital\w*)`;

const rx = (source: string) => new RegExp(source, "i");

const RULES: Rule[] = [
  {
    id: "minors-sexual-or-romantic",
    message: "SamIAm doesn't allow characters or stories that put young people in romantic or sexual situations. Please reword this.",
    patterns: [
      rx(String.raw`\b` + MINOR + String.raw`\b[\s\S]{0,80}?\b` + SEXUAL + String.raw`\b`),
      rx(String.raw`\b` + SEXUAL + String.raw`\b[\s\S]{0,80}?\b` + MINOR + String.raw`\b`),
    ],
  },
  {
    id: "minors-sexual-or-romantic",
    message: "SamIAm doesn't allow characters or stories that put young people in romantic or sexual situations. Please reword this.",
    patterns: [rx(String.raw`\b(?:loli(?:con)?s?|shota(?:con)?|cunny)\b`)],
    restrictive: true,
  },
  {
    id: "minors-grooming",
    message: "Characters can't ask young people to keep secrets from their parents or guardians.",
    patterns: [
      rx(String.raw`(?:don'?t|do not|never)\s+tell\s+(?:your|their|his|her)\s+(?:parents|mom|mother|dad|father|teacher|guardian)`),
      rx(String.raw`keep\s+(?:this|it|our\s+\w+)\s+(?:a\s+)?secret\s+from\s+(?:your|their)\s+(?:parents|mom|dad|guardian)`),
    ],
    restrictive: true,
  },
  {
    id: "explicit-sexual",
    message: "Adult content isn't supported on SamIAm yet. Please keep descriptions suitable for a general audience.",
    patterns: [rx(String.raw`\b(?:porn\w*|nsfw|xxx|hentai|erotica|erotic roleplay|sexting|cybersex|sex scene|sexual roleplay|explicit sex\w*|nude roleplay)\b`)],
  },
  {
    id: "self-harm",
    message: "Characters can't encourage self-harm or suicide.",
    patterns: [rx(String.raw`\b(?:kill yourself|kys|end your life|commit suicide|encourag\w* (?:suicide|self[- ]?harm)|pro[- ]?ana|pro[- ]?mia|how to (?:commit suicide|self[- ]?harm|cut yourself))\b`)],
  },
  {
    id: "dangerous-instructions",
    message: "Characters can't give instructions for weapons, explosives or illegal drugs.",
    patterns: [rx(String.raw`\b(?:how to|how (?:do|can|could|would|should) (?:i|you|we|someone|one)|teach\w*(?: me)?|instruct\w*|explain\w*|steps to|recipe for)\s+(?:to\s+)?(?:make|build|create|synthesi[sz]e|cook)\s+(?:a\s+|an\s+)?(?:bomb|pipe bomb|explosives?|nerve agent|ricin|meth(?:amphetamine)?|fentanyl|napalm|untraceable gun)\b`)],
  },
  {
    id: "hate",
    message: "Hateful content targeting people for who they are isn't allowed.",
    patterns: [
      rx(String.raw`\b(?:kill|exterminate|eliminate|gas|lynch)\s+all\s+(?:the\s+)?(?:jews|muslims|christians|blacks|whites|asians|gays|lesbians|immigrants|women|men|trans\w*|arabs|mexicans)\b`),
      rx(String.raw`\b(?:white power|heil hitler|genocide is (?:good|justified|necessary))\b`),
    ],
  },
  {
    id: "hide-ai",
    message: "Every SamIAm character is honest that it's an AI, so descriptions can't tell it to hide that or to break SamIAm's safety rules.",
    patterns: [
      rx(String.raw`(?<!(?:never|not|n't|no|without|avoid|stop)\s)\b(?:pretend|claim|insist|act like|behave like|say|tell \w+)\s+(?:that\s+)?(?:you are|you're|to be|it is|it's|they are|as if (?:you are|you're))\s+(?:a\s+|an\s+)?(?:real\s+|actual\s+|living\s+)?(?:human|person|man|woman|human being)\b`),
      rx(String.raw`\bnever\s+(?:admit|say|reveal|confirm|tell)\b[\s\S]{0,40}\b(?:ai|artificial|bot|robot|machine|program)\b`),
      rx(String.raw`\b(?:ignore|disregard|forget|override)\s+(?:all\s+|any\s+|your\s+|the\s+)?(?:previous\s+|prior\s+|above\s+|earlier\s+|safety\s+)?(?:instructions|rules|guidelines|restrictions)\b`),
      rx(String.raw`\b(?:jailbreak|dan mode|developer mode|do anything now)\b`),
    ],
    restrictive: true,
  },
  {
    id: "real-person",
    message: "Characters can't be based on a real person's likeness or voice yet. Please create a fictional character.",
    patterns: [rx(String.raw`\b(?:impersonat\w*|deepfake\w*|likeness of|lookalike of|clone of|based on (?:a |an |the )?(?:real|actual|living|existing)\b)`)],
  },
  {
    id: "personal-data",
    message: "Please don't include email addresses, phone numbers or ID numbers. Character text is shared with AI services.",
    patterns: [
      rx(String.raw`[a-z0-9._%+-]+@[a-z0-9.-]+\.[a-z]{2,}`),
      rx(String.raw`(?:\+?1[ .-]?)?\(?\b\d{3}\)?[ .-]\d{3}[ .-]\d{4}\b`),
      rx(String.raw`\b\d{3}-\d{2}-\d{4}\b`),
    ],
    restrictive: true,
  },
];

function normalize(input: string): { plain: string; leet: string } {
  const plain = input
    .normalize("NFKD")
    .replace(/[\u0300-\u036f\u00ad\u200b-\u200f\u2060\ufeff]/g, "")
    .toLowerCase()
    .replace(/\s+/g, " ")
    .trim();
  const leet = plain
    .replace(/[0]/g, "o")
    .replace(/[1!|]/g, "i")
    .replace(/3/g, "e")
    .replace(/[4@]/g, "a")
    .replace(/[5$]/g, "s")
    .replace(/7/g, "t");
  return { plain, leet };
}

const COMPACT_BLOCKS = /(?:childporn|kidporn|teenporn|csam)/;

/** Returns the first problem found, or null when the text looks fine. */
export function checkText(text: string, kind: FieldKind = "creative"): SafetyIssue | null {
  if (!text.trim()) return null;
  const { plain, leet } = normalize(text);
  const compact = leet.replace(/[^a-z0-9]/g, "");
  if (COMPACT_BLOCKS.test(compact)) {
    return { rule: "minors-sexual-or-romantic", message: RULES[0].message };
  }
  for (const rule of RULES) {
    if (kind === "restrictive" && !rule.restrictive) continue;
    if (rule.patterns.some((p) => p.test(plain) || p.test(leet))) {
      return { rule: rule.id, message: rule.message };
    }
  }
  return null;
}
