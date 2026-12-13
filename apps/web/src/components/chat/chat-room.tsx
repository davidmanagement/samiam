"use client";

import { AI_REMINDER_TEXT, aiReminderDue } from "@samiam/character-engine";
import { AI_DISCLOSURE_TEXT, MAX_CHAT_MESSAGE, type CharacterAppearance, type ChatMessageRecord } from "@samiam/shared";
import { AiBadge } from "@samiam/ui";
import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import { CharacterAvatar } from "@/components/character-avatar";
import { useReadAloud, useSpeechToText } from "./use-voice";

type UiMessage = ChatMessageRecord & { pending?: boolean };

type ServerEvent =
  | { type: "accepted"; message: ChatMessageRecord; used: number; cap: number }
  | { type: "notice"; kind: "crisis" | "minor"; message: string }
  | { type: "delta"; text: string }
  | { type: "replace"; text: string }
  | { type: "done"; message: ChatMessageRecord }
  | { type: "memory"; items: string[] }
  | { type: "blocked"; message: string }
  | { type: "limit"; message: string; used: number; cap: number }
  | { type: "budget"; message: string }
  | { type: "error"; message: string };

async function* readEvents(body: ReadableStream<Uint8Array>): AsyncGenerator<ServerEvent> {
  const reader = body.getReader();
  const decoder = new TextDecoder();
  let buffer = "";
  for (;;) {
    const { value, done } = await reader.read();
    if (done) break;
    buffer += decoder.decode(value, { stream: true });
    let nl: number;
    while ((nl = buffer.indexOf("\n")) >= 0) {
      const line = buffer.slice(0, nl).trim();
      buffer = buffer.slice(nl + 1);
      if (line) yield JSON.parse(line) as ServerEvent;
    }
  }
  if (buffer.trim()) yield JSON.parse(buffer) as ServerEvent;
}

const STARTERS = ["Hi! Tell me about yourself.", "Are you an AI?", "What do you remember about me?"];

export interface ChatRoomProps {
  conversationId: string;
  character: { id: string; name: string; appearance: CharacterAppearance; voicePresetId: string };
  initialMessages: ChatMessageRecord[];
  used: number;
  cap: number;
  standIn: boolean;
}

export function ChatRoom({ conversationId, character, initialMessages, used, cap, standIn }: ChatRoomProps) {
  const [messages, setMessages] = useState<UiMessage[]>(initialMessages);
  const [input, setInput] = useState("");
  const [sending, setSending] = useState(false);
  const [notice, setNotice] = useState<{ kind: "blocked" | "limit" | "budget" | "error"; text: string } | null>(null);
  const [safety, setSafety] = useState<{ kind: "crisis" | "minor"; text: string } | null>(null);
  const [remembered, setRemembered] = useState<string[]>([]);
  const [usage, setUsage] = useState({ used, cap });
  const [autoRead, setAutoRead] = useState(false);
  const autoReadRef = useRef(autoRead);
  autoReadRef.current = autoRead;
  const endRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLTextAreaElement>(null);
  const dictationBase = useRef("");
  // "You're talking to an AI" reminder: shown when the chat opens and again at least every 3 hours (D-052).
  const [reminderOpen, setReminderOpen] = useState(true);
  const reminderShownAt = useRef(Date.now());
  const showReminderIfDue = () => {
    if (aiReminderDue(reminderShownAt.current, Date.now())) {
      reminderShownAt.current = Date.now();
      setReminderOpen(true);
    }
  };
  useEffect(() => {
    const timer = window.setInterval(showReminderIfDue, 60_000);
    const onVisible = () => document.visibilityState === "visible" && showReminderIfDue();
    document.addEventListener("visibilitychange", onVisible);
    return () => {
      window.clearInterval(timer);
      document.removeEventListener("visibilitychange", onVisible);
    };
  }, []);

  const speech = useReadAloud(character.voicePresetId, conversationId);
  const speechRef = useRef(speech);
  speechRef.current = speech;
  const mic = useSpeechToText((text) => setInput((dictationBase.current ? dictationBase.current + " " : "") + text));

  useEffect(() => {
    endRef.current?.scrollIntoView({ block: "end" });
  }, [messages, notice, safety, remembered]);

  function toggleMic() {
    if (!mic.listening) dictationBase.current = input.trim();
    mic.toggle();
  }

  async function send(textOverride?: string) {
    const text = (textOverride ?? input).trim();
    if (!text || sending) return;
    showReminderIfDue();
    setSending(true);
    setNotice(null);
    setRemembered([]);
    const tempId = "pending-" + Date.now();
    const patch = (fn: (m: UiMessage) => UiMessage) => setMessages((all) => all.map((m) => (m.id === tempId ? fn(m) : m)));
    try {
      const res = await fetch("/api/conversations/" + conversationId + "/messages", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ content: text }),
      });
      if (res.status === 401) {
        window.location.href = "/login";
        return;
      }
      if (!res.ok || !res.body) throw new Error("bad response");
      for await (const ev of readEvents(res.body)) {
        switch (ev.type) {
          case "accepted":
            setInput("");
            setUsage({ used: ev.used, cap: ev.cap });
            setMessages((all) => [
              ...all,
              ev.message,
              { id: tempId, conversationId, role: "assistant", content: "", createdAt: new Date().toISOString(), pending: true },
            ]);
            break;
          case "notice":
            setSafety({ kind: ev.kind, text: ev.message });
            break;
          case "delta":
            patch((m) => ({ ...m, content: m.content + ev.text }));
            break;
          case "replace":
            patch((m) => ({ ...m, content: ev.text }));
            break;
          case "done":
            patch(() => ({ ...ev.message, pending: false }));
            if (autoReadRef.current) void speechRef.current.toggle(ev.message.id, ev.message.content);
            break;
          case "memory":
            setRemembered(ev.items);
            break;
          case "blocked":
            setNotice({ kind: "blocked", text: ev.message });
            break;
          case "limit":
            setUsage({ used: ev.used, cap: ev.cap });
            setNotice({ kind: "limit", text: ev.message });
            break;
          case "budget":
            setNotice({ kind: "budget", text: ev.message });
            break;
          case "error":
            setNotice({ kind: "error", text: ev.message });
            setMessages((all) => all.filter((m) => m.id !== tempId || m.content));
            break;
        }
      }
    } catch {
      setNotice({ kind: "error", text: "Something went wrong. Please try again." });
      setMessages((all) => all.filter((m) => m.id !== tempId || m.content));
    } finally {
      setMessages((all) => all.map((m) => (m.id === tempId ? { ...m, pending: false } : m)));
      setSending(false);
      inputRef.current?.focus();
    }
  }

  const atLimit = usage.used >= usage.cap;

  return (
    <div className="mx-auto flex max-w-3xl flex-col">
      <header className="flex items-center gap-3 rounded-3xl border border-line bg-white p-3 sm:gap-4 sm:p-4">
        <Link href={"/characters/" + character.id} className="shrink-0" aria-label={"About " + character.name}>
          <CharacterAvatar name={character.name} appearance={character.appearance} size={56} className="h-12 w-12 sm:h-14 sm:w-14" />
        </Link>
        <div className="min-w-0 flex-1">
          <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
            <h1 className="truncate font-display text-xl sm:text-2xl" data-testid="chat-character-name">{character.name}</h1>
            <AiBadge />
          </div>
          <p className="mt-0.5 truncate text-xs text-muted">{AI_DISCLOSURE_TEXT}</p>
        </div>
        <Link
          href={"/characters/" + character.id + "/memories"}
          className="shrink-0 rounded-full border border-line px-3 py-2 text-xs font-medium hover:border-ink sm:text-sm"
        >
          Memories
        </Link>
      </header>

      {reminderOpen && (
        <div
          role="status"
          data-testid="ai-reminder"
          className="mt-3 flex items-start justify-between gap-3 rounded-2xl border border-line bg-accent-soft px-4 py-3 text-sm text-ink"
        >
          <p>
            {AI_REMINDER_TEXT}{" "}
            <Link href="/safety" className="font-medium underline underline-offset-2">
              Safety
            </Link>
          </p>
          <button type="button" onClick={() => setReminderOpen(false)} className="shrink-0 rounded-full border border-line bg-white px-3 py-1 text-xs font-medium hover:border-ink">
            Got it
          </button>
        </div>
      )}

      {standIn && (
        <p className="mt-3 rounded-2xl border border-dashed border-line bg-white/60 px-4 py-2.5 text-xs text-muted" data-testid="standin-banner">
          Demo mode: replies come from SamIAm&apos;s free built-in stand-in, not a real AI model. Real conversations switch on when an AI key is added.
        </p>
      )}

      {safety && (
        <div
          data-testid={safety.kind === "crisis" ? "crisis-banner" : "minor-banner"}
          className="mt-3 rounded-2xl border border-[#f2c4b8] bg-[#fff3ef] px-4 py-3 text-sm text-ink"
        >
          <p className="font-medium">{safety.kind === "crisis" ? "You're not alone." : "SamIAm is for adults."}</p>
          <p className="mt-1 text-muted">{safety.text}</p>
        </div>
      )}

      <ol className="mt-4 flex min-h-[40vh] flex-col gap-4 pb-4" aria-label={"Conversation with " + character.name} aria-live="polite">
        {messages.length === 0 && (
          <li className="rounded-3xl border border-line bg-white p-6 text-center" data-testid="chat-empty">
            <p className="font-display text-2xl">Say hello to {character.name}.</p>
            <p className="mt-1 text-sm text-muted">Pick a starter or write your own.</p>
            <div className="mt-4 flex flex-wrap justify-center gap-2">
              {STARTERS.map((s) => (
                <button
                  key={s}
                  type="button"
                  onClick={() => {
                    setInput(s);
                    inputRef.current?.focus();
                  }}
                  className="rounded-full border border-line bg-paper px-3 py-1.5 text-sm hover:border-ink"
                >
                  {s}
                </button>
              ))}
            </div>
          </li>
        )}
        {messages.map((m) =>
          m.role === "user" ? (
            <li key={m.id} className="flex justify-end" data-testid="message" data-role="user">
              <p className="max-w-[85%] whitespace-pre-wrap break-words rounded-3xl rounded-br-md bg-ink px-4 py-3 text-[15px] leading-relaxed text-paper">
                {m.content}
              </p>
            </li>
          ) : (
            <li key={m.id} className="flex items-end gap-2" data-testid="message" data-role="assistant" data-pending={m.pending ? "true" : "false"}>
              <CharacterAvatar name={character.name} appearance={character.appearance} size={32} decorative className="mb-7 h-8 w-8" />
              <div className="min-w-0 max-w-[85%]">
                <p className="mb-1 flex items-center gap-1.5 pl-1 text-xs text-muted">
                  {character.name}
                  <span className="rounded-full bg-ink px-1.5 py-px text-[10px] font-semibold uppercase tracking-wider text-paper" title="AI character">
                    AI
                  </span>
                </p>
                <div className="whitespace-pre-wrap break-words rounded-3xl rounded-bl-md border border-line bg-white px-4 py-3 text-[15px] leading-relaxed" data-testid="message-text">
                  {m.content || (
                    <span className="inline-flex gap-1 py-1" aria-label={character.name + " is typing"}>
                      <span className="h-1.5 w-1.5 animate-pulse rounded-full bg-muted" />
                      <span className="h-1.5 w-1.5 animate-pulse rounded-full bg-muted [animation-delay:150ms]" />
                      <span className="h-1.5 w-1.5 animate-pulse rounded-full bg-muted [animation-delay:300ms]" />
                    </span>
                  )}
                </div>
                {!m.pending && m.content && (
                  <button
                    type="button"
                    disabled={!speech.available}
                    onClick={() => speech.toggle(m.id, m.content)}
                    aria-label={(speech.playingId === m.id ? "Stop reading" : "Read aloud") + ": " + m.content.slice(0, 40)}
                    className="mt-1 rounded-full px-2 py-1 text-xs text-muted hover:bg-white hover:text-ink disabled:cursor-not-allowed disabled:opacity-50"
                    data-testid="read-aloud"
                  >
                    {speech.playingId === m.id ? "■ Stop" : "▶ Listen"}
                  </button>
                )}
              </div>
            </li>
          ),
        )}
        {remembered.length > 0 && (
          <li className="self-center rounded-full bg-accent-soft px-4 py-2 text-xs text-ink" data-testid="memory-chip">
            {character.name} will remember: {remembered.join(" ")}{" "}
            <Link href={"/characters/" + character.id + "/memories"} className="font-medium underline underline-offset-2">
              Manage
            </Link>
          </li>
        )}
      </ol>
      <div ref={endRef} />

      <div className="sticky bottom-0 -mx-2 bg-paper/95 px-2 pb-3 pt-2 backdrop-blur">
        {notice && (
          <p
            data-testid="chat-notice"
            data-kind={notice.kind}
            className={
              "mb-2 rounded-2xl px-4 py-2.5 text-sm " +
              (notice.kind === "limit" || notice.kind === "budget" ? "bg-accent-soft text-ink" : "bg-[#fdecea] text-[#8a1c12]")
            }
          >
            {notice.text}
            {notice.kind === "limit" && /See Plans/.test(notice.text) && (
              <>
                {" "}
                <a href="/pricing" className="font-medium underline underline-offset-4">
                  View plans
                </a>
              </>
            )}
          </p>
        )}
        <form
          onSubmit={(e) => {
            e.preventDefault();
            void send();
          }}
          className="flex items-end gap-2 rounded-3xl border border-line bg-white p-2 shadow-sm focus-within:border-ink"
        >
          <button
            type="button"
            onClick={toggleMic}
            disabled={!mic.supported || sending}
            aria-pressed={mic.listening}
            aria-label={mic.listening ? "Stop voice input" : "Start voice input"}
            className={
              "grid h-10 w-10 shrink-0 place-items-center rounded-full text-lg transition-colors disabled:cursor-not-allowed disabled:opacity-40 " +
              (mic.listening ? "bg-ember text-white" : "bg-paper text-ink hover:bg-accent-soft")
            }
          >
            <svg aria-hidden viewBox="0 0 24 24" className="h-5 w-5" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round">
              <rect x="9" y="3" width="6" height="11" rx="3" />
              <path d="M5 11a7 7 0 0 0 14 0M12 18v3" />
            </svg>
          </button>
          <label htmlFor="chat-input" className="sr-only">
            {"Message " + character.name}
          </label>
          <textarea
            id="chat-input"
            ref={inputRef}
            value={input}
            onChange={(e) => setInput(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === "Enter" && !e.shiftKey && !e.nativeEvent.isComposing) {
                e.preventDefault();
                void send();
              }
            }}
            rows={Math.min(5, Math.max(1, input.split("\n").length))}
            maxLength={MAX_CHAT_MESSAGE}
            placeholder={mic.listening ? "Listening..." : "Message " + character.name}
            className="max-h-40 min-h-10 flex-1 resize-none bg-transparent px-2 py-2 text-[15px] outline-none placeholder:text-muted"
          />
          <button
            type="submit"
            disabled={sending || !input.trim() || atLimit}
            className="h-10 shrink-0 rounded-full bg-ink px-4 text-sm font-medium text-paper transition-colors hover:bg-accent disabled:cursor-not-allowed disabled:opacity-40"
          >
            {sending ? "Sending" : "Send"}
          </button>
        </form>
        <div className="mt-2 flex flex-wrap items-center justify-between gap-x-4 gap-y-1 px-2 text-xs text-muted">
          <span data-testid="usage-count">
            {usage.used} of {usage.cap} messages used today
          </span>
          <label className="inline-flex items-center gap-2">
            <input
              type="checkbox"
              checked={autoRead}
              disabled={!speech.available}
              onChange={(e) => setAutoRead(e.target.checked)}
              className="h-4 w-4 accent-[#5b3df5]"
            />
            Read replies aloud
          </label>
          <span data-testid="ai-voice-note">AI-generated voice</span>
        </div>
        <p className="mt-1 px-2 text-xs text-muted" data-testid="minor-suitability">
          AI companions may not be suitable for some minors. SamIAm is for adults 18 and over.{" "}
          <Link href="/safety" className="underline underline-offset-2">
            Safety
          </Link>
        </p>
        {(mic.supported === false || speech.available === false) && (
          <p className="mt-1 px-2 text-xs text-muted" data-testid="voice-unsupported">
            {mic.supported === false ? "Voice input isn't supported in this browser. You can still type. " : ""}
            {speech.available === false ? "Read-aloud isn't available in this browser." : ""}
          </p>
        )}
        {mic.error && (
          <p className="mt-1 px-2 text-xs text-[#8a1c12]" data-testid="voice-error">
            {mic.error}
          </p>
        )}
      </div>
    </div>
  );
}
