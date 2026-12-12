import { FORMALITIES, SLIDERS, TONES, deriveTraits } from "@samiam/character-engine";
import { AI_DISCLOSURE_TEXT } from "@samiam/shared";
import { AiBadge } from "@samiam/ui";
import { getVoicePreset } from "@samiam/voice-engine";
import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { CharacterAvatar } from "@/components/character-avatar";
import { startConversationAction } from "@/app/actions/chat";
import { ConversationList } from "@/components/chat/conversation-list";
import { DeleteCharacterButton } from "@/components/delete-character";
import { VoicePreviewButton } from "@/components/voice-preview";
import { getBackend } from "@/lib/server/backend";
import { requireContext } from "@/lib/server/session";

export const metadata: Metadata = { title: "Character" };

const ID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export default async function CharacterPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const ctx = await requireContext();
  if (!ID_RE.test(id)) notFound();
  const data = getBackend().data;
  const c = await data.getCharacter(ctx, id);
  if (!c) notFound();
  const [conversations, memories] = await Promise.all([data.listConversations(ctx, id), data.listMemories(ctx, id)]);

  const voice = getVoicePreset(c.voice.presetId);
  const tone = TONES.find((t) => t.id === c.behavior.tone)?.label ?? c.behavior.tone;
  const formality = FORMALITIES.find((f) => f.id === c.behavior.formality)?.label ?? c.behavior.formality;
  const traits = deriveTraits(c.personality.sliders);

  return (
    <div className="space-y-8">
      <Link href="/dashboard" className="text-sm text-muted hover:text-ink">
        ← All characters
      </Link>

      <section className="flex flex-col gap-6 rounded-[2rem] border border-line bg-white p-6 sm:flex-row sm:items-center sm:p-8">
        <CharacterAvatar name={c.name} appearance={c.appearance} size={128} className="h-28 w-28 sm:h-32 sm:w-32" />
        <div className="min-w-0 flex-1">
          <div className="flex flex-wrap items-center gap-3">
            <h1 className="font-display text-4xl" data-testid="character-name">{c.name}</h1>
            <AiBadge />
          </div>
          {c.tagline && <p className="mt-2 text-lg text-muted">{c.tagline}</p>}
          <div className="mt-4 flex flex-wrap gap-2">
            {traits.map((t) => (
              <span key={t} className="rounded-full bg-paper px-3 py-1 text-sm text-muted">
                {t}
              </span>
            ))}
          </div>
          <div className="mt-6 flex flex-wrap items-center gap-3">
            <form action={startConversationAction}>
              <input type="hidden" name="characterId" value={c.id} />
              <button type="submit" className="rounded-full bg-ink px-5 py-2.5 text-sm font-medium text-paper hover:bg-accent">
                Start a conversation
              </button>
            </form>
            <Link href={"/characters/" + c.id + "/edit"} className="rounded-full border border-line px-5 py-2.5 text-sm font-medium hover:border-ink">
              Edit
            </Link>
            <DeleteCharacterButton id={c.id} name={c.name} />
          </div>
        </div>
      </section>

      <div className="grid gap-6 lg:grid-cols-2">
        <section className="rounded-3xl border border-line bg-white p-6">
          <h2 className="text-lg font-medium">Background</h2>
          <p className="mt-3 whitespace-pre-line leading-relaxed text-muted">{c.background}</p>
        </section>

        <section className="rounded-3xl border border-line bg-white p-6">
          <h2 className="text-lg font-medium">Personality</h2>
          <dl className="mt-4 space-y-4">
            {SLIDERS.map((s) => {
              const v = c.personality.sliders[s.key] ?? 50;
              return (
                <div key={s.key}>
                  <dt className="flex justify-between text-sm">
                    <span>{s.label}</span>
                    <span className="text-muted">{v <= 30 ? s.low : v >= 70 ? s.high : "Balanced"}</span>
                  </dt>
                  <dd className="mt-1.5 h-1.5 overflow-hidden rounded-full bg-paper">
                    <div className="h-full rounded-full bg-accent" style={{ width: v + "%" }} />
                  </dd>
                </div>
              );
            })}
          </dl>
        </section>

        <section className="rounded-3xl border border-line bg-white p-6">
          <h2 className="text-lg font-medium">Behavior</h2>
          <dl className="mt-3 space-y-2 text-sm">
            <div className="flex gap-3"><dt className="w-24 shrink-0 text-muted">Tone</dt><dd>{tone}</dd></div>
            <div className="flex gap-3"><dt className="w-24 shrink-0 text-muted">Formality</dt><dd>{formality}</dd></div>
            <div className="flex gap-3"><dt className="w-24 shrink-0 text-muted">Boundaries</dt><dd>{c.behavior.boundaries || "None set"}</dd></div>
            <div className="flex gap-3"><dt className="w-24 shrink-0 text-muted">Avoids</dt><dd>{c.behavior.avoidTopics.length ? c.behavior.avoidTopics.join(", ") : "Nothing in particular"}</dd></div>
          </dl>
        </section>

        <section className="rounded-3xl border border-line bg-white p-6">
          <h2 className="text-lg font-medium">Voice</h2>
          <p className="mt-3 font-medium">{voice.label}</p>
          <p className="text-sm text-muted">{voice.description}</p>
          <div className="mt-4">
            <VoicePreviewButton presetId={voice.id} name={c.name} label={voice.label} />
          </div>
        </section>
      </div>

      <section className="space-y-4">
        <div className="flex flex-wrap items-end justify-between gap-3">
          <div>
            <h2 className="font-display text-2xl">Conversations</h2>
            <p className="mt-1 text-sm text-muted">{AI_DISCLOSURE_TEXT}</p>
          </div>
          <Link href={"/characters/" + c.id + "/memories"} className="rounded-full border border-line bg-white px-4 py-2 text-sm hover:border-ink" data-testid="memories-link">
            What {c.name} remembers ({memories.length})
          </Link>
        </div>
        {conversations.length ? (
          <ConversationList items={conversations} showCharacter={false} />
        ) : (
          <p className="rounded-3xl border border-dashed border-line bg-white/60 p-6 text-sm text-muted">
            No conversations yet. Start one above, by text or with your voice.
          </p>
        )}
      </section>
    </div>
  );
}
