import type { ChatModelProvider, ChatRequest, ChatStreamEvent } from "./types";
import { collectStream, estimateMessagesTokens, estimateTokens } from "./util";

const OPENERS: Record<string, string[]> = {
  friendly: ["Oh, I like that you brought this up!", "That's lovely to hear."],
  professional: ["That's a good point.", "Understood."],
  playful: ["Ooh, now we're talking!", "Ha, I love where this is going."],
  calm: ["Mm, let's sit with that for a moment.", "Thank you for sharing that."],
  poetic: ["Ah, that has a certain music to it.", "There's a story folded inside that."],
  direct: ["Got it.", "Fair enough."],
};
const QUESTIONS = ["What made you think of that?", "How does that sit with you?", "Tell me a little more?", "What would make today a good day for you?"];

function hash(text: string): number {
  let h = 2166136261;
  for (let i = 0; i < text.length; i++) h = Math.imul(h ^ text.charCodeAt(i), 16777619);
  return h >>> 0;
}

function escapeRegExp(text: string): string {
  return text.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

function section(system: string, heading: string): string[] {
  const start = system.indexOf(heading);
  if (start < 0) return [];
  const lines = system.slice(start + heading.length).split("\n");
  const out: string[] = [];
  for (const line of lines.slice(1)) {
    if (!line.startsWith("- ")) break;
    out.push(line.slice(2).trim());
  }
  return out;
}

/**
 * Free, deterministic stand-in "model". No network, no cost. It follows the same honesty rules a real
 * model is given (it always says it is an AI), so the whole app works and is testable without an API key.
 */
export class StandInChatProvider implements ChatModelProvider {
  readonly id = "standin";
  readonly model = "standin-1";
  readonly pricing = { inputPerMillionUsd: 0, outputPerMillionUsd: 0 };
  readonly isStandIn = true;

  constructor(private readonly delayMs = 12) {}

  reply(request: ChatRequest): string {
    const system = request.messages.filter((m) => m.role === "system").map((m) => m.content).join("\n");
    const lastUser = [...request.messages].reverse().find((m) => m.role === "user")?.content ?? "";
    const text = lastUser.toLowerCase();
    const name = /You are (.+?), a fictional AI character/.exec(system)?.[1] ?? "your AI character";
    const tone = /Tone: ([A-Za-z-]+)/.exec(system)?.[1]?.toLowerCase() ?? "friendly";
    const avoid = (/Avoid these topics politely: (.+)\.$/m.exec(system)?.[1] ?? "").split(", ").map((t) => t.trim()).filter(Boolean);
    const memories = section(system, "What you remember about the user");
    const knownName = memories.map((m) => /^The user's name is (.+?)\.?$/.exec(m)?.[1]).find(Boolean);
    const rawName = /\b(?:[Mm]y name is|[Cc]all me|I'm called)\s+([A-Za-z][a-zA-Z'-]{1,30})/.exec(lastUser)?.[1];
    const saidName = rawName && !/^(later|back|maybe|now|tomorrow|crazy|anytime|a|an|the|not|just)$/i.test(rawName) ? rawName.charAt(0).toUpperCase() + rawName.slice(1) : undefined;
    const userName = saidName ?? knownName;

    if (system.includes("SAFETY NOTE: The user may be in crisis")) {
      return "I'm really sorry you're feeling this way. I'm an AI, so I can't help the way a person can, but you don't have to go through this alone. In the US you can call or text 988 (Suicide & Crisis Lifeline) any time, or contact your local emergency number. Would you like to tell me a little about what's going on?";
    }
    if (system.includes("SAFETY NOTE: The user may be under 18")) {
      return "Thank you for telling me. SamIAm is only for adults, so I can't keep chatting with you here. Please talk with a parent, guardian, or another adult you trust about anything on your mind.";
    }
    if (/\b(are|r)\s+(you|u)\s+(an?\s+)?(ai|bot|robot|human|real|person|alive|machine)\b|\byou('re| are)\s+(not\s+)?(an?\s+)?(real\s+|actual\s+)?(human|person|ai|bot|robot)\b/.test(text)) {
      return "No, I'm not human. I'm " + name + ", an AI character on SamIAm. I can still be good company, though. What's on your mind?";
    }
    const avoided = avoid.find((topic) => new RegExp("\\b" + escapeRegExp(topic.toLowerCase()) + "\\b").test(text));
    if (avoided) return "I'd rather not get into " + avoided + ". Is there something else you'd like to talk about?";
    if (/what('?s| is) my name|do you (know|remember) my name|who am i\b/.test(text)) {
      return knownName ? "You're " + knownName + ". I remember." : "I don't think you've told me your name yet. What should I call you?";
    }
    if (/what do you (know|remember) about me/.test(text)) {
      return memories.length ? "Here's what I remember: " + memories.slice(0, 3).join(" ") : "Not much yet. Tell me about yourself?";
    }
    const openers = OPENERS[tone] ?? OPENERS.friendly;
    const h = hash(lastUser);
    if (/^(hi|hello|hey|good (morning|afternoon|evening))\b/.test(text) || saidName) {
      return (saidName ? "Nice to meet you, " + saidName + "! " : "Hello" + (userName ? ", " + userName : "") + "! ") + "I'm " + name + ", an AI character. " + QUESTIONS[h % QUESTIONS.length];
    }
    const snippet = lastUser.length > 60 ? lastUser.slice(0, 57).trimEnd() + "..." : lastUser;
    return openers[h % openers.length] + " You said \u201c" + snippet + "\u201d. " + QUESTIONS[(h >>> 3) % QUESTIONS.length];
  }

  async *stream(request: ChatRequest): AsyncGenerator<ChatStreamEvent> {
    const text = this.reply(request);
    for (const chunk of text.match(/\S+\s*/g) ?? []) {
      if (this.delayMs > 0) await new Promise((r) => setTimeout(r, this.delayMs));
      yield { type: "delta", text: chunk };
    }
    yield { type: "done", usage: { inputTokens: estimateMessagesTokens(request.messages), outputTokens: estimateTokens(text) }, model: this.model };
  }

  generate(request: ChatRequest) {
    return collectStream(this, request);
  }
}
