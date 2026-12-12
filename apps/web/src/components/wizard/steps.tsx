"use client";

import { AVATAR_BACKDROPS, AVATAR_PALETTES, AVATAR_PRESETS, isAvatarPreset } from "@samiam/avatar-engine";
import {
  FIELD_LIMITS,
  FORMALITIES,
  NAME_IDEAS,
  PERSONALITY_PRESETS,
  SLIDERS,
  SUGGESTED_AVOID_TOPICS,
  TONES,
  applyPersonalityPreset,
  deriveTraits,
  type StepId,
  type ValidationIssue,
} from "@samiam/character-engine";
import type { Backdrop, CharacterInput } from "@samiam/shared";
import { VOICE_PRESETS } from "@samiam/voice-engine";
import { useState } from "react";
import { CharacterAvatar } from "@/components/character-avatar";
import { previewLine, useVoicePreview } from "@/components/voice-preview";
import { Counter, FieldError, Pill, Tile, textInput } from "./ui";

export interface StepProps {
  data: CharacterInput;
  setData: (updater: (d: CharacterInput) => CharacterInput) => void;
  issues: ValidationIssue[];
}

const pick = <T,>(items: readonly T[]) => items[Math.floor(Math.random() * items.length)];

export function NameStep({ data, setData, issues }: StepProps) {
  return (
    <div className="space-y-6">
      <div>
        <label htmlFor="c-name" className="block text-sm font-medium">
          Name
        </label>
        <div className="flex gap-2">
          <input
            id="c-name"
            value={data.name}
            maxLength={FIELD_LIMITS.name}
            autoComplete="off"
            placeholder="e.g. Mara Quill"
            onChange={(e) => setData((d) => ({ ...d, name: e.target.value }))}
            className={textInput}
          />
          <button
            type="button"
            onClick={() => setData((d) => ({ ...d, name: pick(NAME_IDEAS) }))}
            className="mt-2 shrink-0 rounded-xl border border-line bg-white px-4 text-sm hover:border-ink"
          >
            Surprise me
          </button>
        </div>
        <FieldError issues={issues} field="name" />
      </div>
      <div>
        <div className="flex items-baseline justify-between">
          <label htmlFor="c-tagline" className="block text-sm font-medium">
            Tagline <span className="font-normal text-muted">(optional)</span>
          </label>
          <Counter value={data.tagline} max={FIELD_LIMITS.tagline} />
        </div>
        <input
          id="c-tagline"
          value={data.tagline}
          autoComplete="off"
          placeholder="e.g. Retired lighthouse keeper and storyteller"
          onChange={(e) => setData((d) => ({ ...d, tagline: e.target.value }))}
          className={textInput}
        />
        <FieldError issues={issues} field="tagline" />
      </div>
      <p className="rounded-2xl bg-accent-soft px-4 py-3 text-sm">
        Characters on SamIAm are always fictional and always labeled as AI. Please don&apos;t use a real person&apos;s name or likeness.
      </p>
    </div>
  );
}

export function AppearanceStep({ data, setData, issues }: StepProps) {
  const a = data.appearance;
  const set = (patch: Partial<CharacterInput["appearance"]>) => setData((d) => ({ ...d, appearance: { ...d.appearance, ...patch } }));
  return (
    <div className="space-y-8">
      <fieldset>
        <legend className="text-sm font-medium">Style</legend>
        <div className="mt-3 grid grid-cols-2 gap-3 sm:grid-cols-4">
          {AVATAR_PRESETS.map((p) => (
            <Tile key={p.id} group="avatar-style" value={p.id} checked={a.presetId === p.id} onSelect={(v) => set({ presetId: v })}>
              <CharacterAvatar name={p.label} appearance={{ ...a, presetId: p.id }} size={72} decorative className="mx-auto" />
              <span className="mt-2 block text-center text-sm font-medium">{p.label}</span>
              <span className="block text-center text-xs text-muted">{p.description}</span>
            </Tile>
          ))}
        </div>
      </fieldset>

      <fieldset>
        <legend className="text-sm font-medium">Colors</legend>
        <div className="mt-3 flex flex-wrap gap-3">
          {AVATAR_PALETTES.map((p) => (
            <label key={p.id} className="relative cursor-pointer">
              <input
                type="radio"
                name="avatar-palette"
                value={p.id}
                checked={a.paletteId === p.id}
                onChange={() => set({ paletteId: p.id })}
                className="peer sr-only"
                aria-label={p.label}
              />
              <span
                className="block h-11 w-11 rounded-full ring-offset-2 ring-offset-paper transition peer-checked:ring-4 peer-checked:ring-ink peer-focus-visible:ring-4 peer-focus-visible:ring-accent"
                style={{ background: "linear-gradient(135deg," + p.colors[0] + "," + p.colors[1] + ")" }}
                title={p.label}
              />
            </label>
          ))}
        </div>
      </fieldset>

      <fieldset>
        <legend className="text-sm font-medium">Background</legend>
        <div className="mt-3 flex flex-wrap gap-2">
          {AVATAR_BACKDROPS.map((b) => (
            <Pill key={b.id} group="avatar-backdrop" value={b.id} checked={a.backdrop === b.id} onSelect={(v) => set({ backdrop: v as Backdrop })}>
              {b.label}
            </Pill>
          ))}
        </div>
      </fieldset>

      <button
        type="button"
        onClick={() => {
          const pickedPreset = pick(AVATAR_PRESETS.filter((p) => isAvatarPreset(p.id)));
          set({ presetId: pickedPreset.id, paletteId: pick(AVATAR_PALETTES).id, backdrop: pick(AVATAR_BACKDROPS).id });
        }}
        className="rounded-full border border-line bg-white px-5 py-2.5 text-sm font-medium hover:border-ink"
      >
        ✦ Surprise me
      </button>
      <FieldError issues={issues} field="appearance" />
      <p className="text-xs text-muted">Every look is an original illustration, and it always carries a small AI badge. No real photos.</p>
    </div>
  );
}

export function VoiceStep({ data, setData, issues }: StepProps) {
  const { available, playing, play } = useVoicePreview();
  return (
    <div>
      <div className="grid gap-3 sm:grid-cols-2">
        {VOICE_PRESETS.map((v) => {
          const isPlaying = playing === v.id;
          return (
            <div
              key={v.id}
              className="relative rounded-2xl border border-line bg-white transition has-[:checked]:border-accent has-[:checked]:ring-4 has-[:checked]:ring-accent-soft has-[:focus-visible]:ring-4 has-[:focus-visible]:ring-accent/40"
            >
              <label className="flex cursor-pointer items-start gap-3 p-4 pr-28">
                <input
                  type="radio"
                  name="voice"
                  value={v.id}
                  checked={data.voice.presetId === v.id}
                  onChange={() => setData((d) => ({ ...d, voice: { presetId: v.id } }))}
                  className="mt-1 h-4 w-4 accent-accent"
                />
                <span>
                  <span className="block font-medium">{v.label}</span>
                  <span className="block text-sm text-muted">{v.description}</span>
                </span>
              </label>
              <button
                type="button"
                disabled={!available}
                aria-label={(isPlaying ? "Stop " : "Preview ") + v.label}
                onClick={() => play(v.id, previewLine(data.name))}
                className="absolute right-3 top-1/2 -translate-y-1/2 rounded-full border border-line bg-paper px-3 py-1.5 text-xs font-medium hover:border-ink disabled:cursor-not-allowed disabled:opacity-50"
              >
                {isPlaying ? "■ Stop" : "▶ Preview"}
              </button>
            </div>
          );
        })}
      </div>
      {!available && <p className="mt-3 text-sm text-muted">Voice preview isn&apos;t available in this browser, but you can still pick a voice.</p>}
      <FieldError issues={issues} field="voice" />
      <p className="mt-4 text-xs text-muted">
        Previews use your device&apos;s built-in speech, so they sound different on different devices. Studio-quality voices come later.
      </p>
    </div>
  );
}

export function PersonalityStep({ data, setData, issues }: StepProps) {
  const sliders = data.personality.sliders;
  return (
    <div className="space-y-8">
      <fieldset>
        <legend className="text-sm font-medium">Start from a preset</legend>
        <div className="mt-3 grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
          {PERSONALITY_PRESETS.map((p) => (
            <Tile key={p.id} group="personality-preset" value={p.id} checked={data.personality.presetId === p.id} onSelect={(v) => setData((d) => applyPersonalityPreset(d, v))}>
              <span className="block font-medium">{p.label}</span>
              <span className="block text-sm text-muted">{p.blurb}</span>
            </Tile>
          ))}
        </div>
        {data.personality.presetId === null && <p className="mt-3 text-sm text-muted">Custom: you&apos;ve fine-tuned the sliders yourself.</p>}
      </fieldset>

      <div className="space-y-6">
        {SLIDERS.map((s) => (
          <div key={s.key}>
            <div className="flex items-baseline justify-between">
              <label htmlFor={"slider-" + s.key} className="text-sm font-medium">
                {s.label}
              </label>
              <span className="text-xs tabular-nums text-muted">{sliders[s.key]}</span>
            </div>
            <input
              id={"slider-" + s.key}
              type="range"
              min={0}
              max={100}
              step={5}
              value={sliders[s.key] ?? 50}
              onChange={(e) =>
                setData((d) => ({ ...d, personality: { presetId: null, sliders: { ...d.personality.sliders, [s.key]: Number(e.target.value) } } }))
              }
              className="mt-2 h-2 w-full cursor-pointer accent-accent"
            />
            <div className="mt-1 flex justify-between text-xs text-muted">
              <span>{s.low}</span>
              <span>{s.high}</span>
            </div>
          </div>
        ))}
      </div>
      <FieldError issues={issues} field="personality" />
      <div>
        <p className="text-sm font-medium">They come across as</p>
        <div className="mt-2 flex flex-wrap gap-2" data-testid="derived-traits">
          {deriveTraits(sliders).map((t) => (
            <span key={t} className="rounded-full bg-accent-soft px-3 py-1 text-sm">
              {t}
            </span>
          ))}
        </div>
      </div>
    </div>
  );
}

const STORY_STARTERS = ["{name} grew up in ", "What {name} cares about most is ", "{name} once ", "Their biggest hope is "];

export function StoryStep({ data, setData, issues }: StepProps) {
  const name = data.name.trim() || "They";
  return (
    <div>
      <div className="flex items-baseline justify-between">
        <label htmlFor="c-background" className="block text-sm font-medium">
          Background story
        </label>
        <Counter value={data.background} max={FIELD_LIMITS.background} />
      </div>
      <textarea
        id="c-background"
        rows={9}
        value={data.background}
        onChange={(e) => setData((d) => ({ ...d, background: e.target.value }))}
        placeholder="Kept the light at Gull Point for thirty years, and still talks to the sea like an old friend…"
        className={textInput + " resize-y"}
      />
      <FieldError issues={issues} field="background" />
      <p className="mt-4 text-sm text-muted">Need a nudge? Tap a starter to add it:</p>
      <div className="mt-2 flex flex-wrap gap-2">
        {STORY_STARTERS.map((s) => {
          const text = s.replace("{name}", name);
          return (
            <button
              key={s}
              type="button"
              onClick={() => setData((d) => ({ ...d, background: (d.background ? d.background.trimEnd() + " " : "") + text }))}
              className="rounded-full border border-line bg-white px-3 py-1.5 text-sm hover:border-ink"
            >
              {text.trim()}…
            </button>
          );
        })}
      </div>
      <p className="mt-4 text-xs text-muted">Please don&apos;t include real people&apos;s details, contact information or private data.</p>
    </div>
  );
}

export function BehaviorStep({ data, setData, issues }: StepProps) {
  const [topic, setTopic] = useState("");
  const b = data.behavior;
  const setB = (patch: Partial<CharacterInput["behavior"]>) => setData((d) => ({ ...d, behavior: { ...d.behavior, ...patch } }));
  const addTopic = (raw: string) => {
    const t = raw.trim();
    if (!t) return;
    setB({ avoidTopics: b.avoidTopics.some((x) => x.toLowerCase() === t.toLowerCase()) ? b.avoidTopics : [...b.avoidTopics, t] });
    setTopic("");
  };
  return (
    <div className="space-y-8">
      <fieldset>
        <legend className="text-sm font-medium">Tone of voice</legend>
        <div className="mt-3 flex flex-wrap gap-2">
          {TONES.map((t) => (
            <Pill key={t.id} group="tone" value={t.id} checked={b.tone === t.id} onSelect={(v) => setB({ tone: v })}>
              {t.label}
            </Pill>
          ))}
        </div>
        <FieldError issues={issues} field="tone" />
      </fieldset>

      <fieldset>
        <legend className="text-sm font-medium">How formal?</legend>
        <div className="mt-3 grid gap-3 sm:grid-cols-3">
          {FORMALITIES.map((f) => (
            <Tile key={f.id} group="formality" value={f.id} checked={b.formality === f.id} onSelect={(v) => setB({ formality: v })}>
              <span className="block font-medium">{f.label}</span>
              <span className="block text-sm text-muted">{f.blurb}</span>
            </Tile>
          ))}
        </div>
        <FieldError issues={issues} field="formality" />
      </fieldset>

      <div>
        <div className="flex items-baseline justify-between">
          <label htmlFor="c-boundaries" className="block text-sm font-medium">
            Boundaries <span className="font-normal text-muted">(optional)</span>
          </label>
          <Counter value={b.boundaries} max={FIELD_LIMITS.boundaries} />
        </div>
        <textarea
          id="c-boundaries"
          rows={3}
          value={b.boundaries}
          onChange={(e) => setB({ boundaries: e.target.value })}
          placeholder="Things they should never do. e.g. Never give medical diagnoses. Never be sarcastic about someone's feelings."
          className={textInput + " resize-y"}
        />
        <FieldError issues={issues} field="boundaries" />
      </div>

      <div>
        <label htmlFor="c-topic" className="block text-sm font-medium">
          Topics to avoid <span className="font-normal text-muted">(optional)</span>
        </label>
        <div className="flex gap-2">
          <input
            id="c-topic"
            value={topic}
            maxLength={FIELD_LIMITS.avoidTopic}
            autoComplete="off"
            placeholder="Type a topic and press Enter"
            onChange={(e) => setTopic(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === "Enter") {
                e.preventDefault();
                addTopic(topic);
              }
            }}
            className={textInput}
          />
          <button type="button" onClick={() => addTopic(topic)} className="mt-2 shrink-0 rounded-xl border border-line bg-white px-4 text-sm hover:border-ink">
            Add
          </button>
        </div>
        <FieldError issues={issues} field="avoidTopics" />
        {b.avoidTopics.length > 0 && (
          <ul className="mt-3 flex flex-wrap gap-2" data-testid="avoid-topics">
            {b.avoidTopics.map((t) => (
              <li key={t} className="flex items-center gap-1 rounded-full bg-ink py-1 pl-3 pr-1 text-sm text-paper">
                {t}
                <button
                  type="button"
                  aria-label={"Remove " + t}
                  onClick={() => setB({ avoidTopics: b.avoidTopics.filter((x) => x !== t) })}
                  className="flex h-6 w-6 items-center justify-center rounded-full hover:bg-paper/20"
                >
                  ×
                </button>
              </li>
            ))}
          </ul>
        )}
        <div className="mt-3 flex flex-wrap gap-2">
          {SUGGESTED_AVOID_TOPICS.filter((t) => !b.avoidTopics.some((x) => x.toLowerCase() === t.toLowerCase())).map((t) => (
            <button key={t} type="button" onClick={() => addTopic(t)} className="rounded-full border border-dashed border-line px-3 py-1 text-sm text-muted hover:border-ink hover:text-ink">
              + {t}
            </button>
          ))}
        </div>
      </div>

      <div className="rounded-2xl border border-line bg-white px-5 py-4 text-sm">
        <p className="font-medium">Always on (can&apos;t be turned off)</p>
        <ul className="mt-2 list-disc space-y-1 pl-5 text-muted">
          <li>Says it&apos;s an AI whenever asked, and never claims to be human.</li>
          <li>Won&apos;t encourage harm, or deceive or pressure people.</li>
          <li>No romantic or sexual conversation involving anyone under 18.</li>
          <li>Points people in crisis toward real help.</li>
        </ul>
      </div>
    </div>
  );
}

export function ReviewStep({
  data,
  setData,
  issues,
  goTo,
}: StepProps & { goTo: (step: StepId) => void }) {
  const voice = VOICE_PRESETS.find((v) => v.id === data.voice.presetId);
  const tone = TONES.find((t) => t.id === data.behavior.tone)?.label;
  const formality = FORMALITIES.find((f) => f.id === data.behavior.formality)?.label;
  const Row = ({ label, step, children }: { label: string; step: StepId; children: React.ReactNode }) => (
    <div className="flex items-start justify-between gap-4 border-b border-line py-4 last:border-0">
      <div className="min-w-0">
        <p className="text-xs uppercase tracking-wider text-muted">{label}</p>
        <div className="mt-1 text-sm">{children}</div>
      </div>
      <button type="button" onClick={() => goTo(step)} aria-label={"Edit " + label} className="shrink-0 text-sm underline underline-offset-4 hover:text-accent">
        Edit
      </button>
    </div>
  );
  return (
    <div>
      <div className="rounded-3xl border border-line bg-white px-5">
        <Row label="Name" step="name">
          <p className="font-display text-xl">{data.name || "—"}</p>
          {data.tagline && <p className="text-muted">{data.tagline}</p>}
        </Row>
        <Row label="Look" step="appearance">
          <CharacterAvatar name={data.name || "Character"} appearance={data.appearance} size={56} />
        </Row>
        <Row label="Voice" step="voice">
          {voice?.label} <span className="text-muted">· {voice?.description}</span>
        </Row>
        <Row label="Personality" step="personality">
          {deriveTraits(data.personality.sliders).join(" · ")}
        </Row>
        <Row label="Story" step="story">
          <p className="line-clamp-4 whitespace-pre-line text-muted">{data.background || "—"}</p>
        </Row>
        <Row label="Behavior" step="behavior">
          {tone}, {formality?.toLowerCase()}
          {data.behavior.boundaries && <p className="mt-1 text-muted">Boundaries: {data.behavior.boundaries}</p>}
          {data.behavior.avoidTopics.length > 0 && <p className="mt-1 text-muted">Avoids: {data.behavior.avoidTopics.join(", ")}</p>}
        </Row>
      </div>

      <label className="mt-6 flex cursor-pointer items-start gap-3 rounded-2xl bg-accent-soft px-5 py-4 text-sm">
        <input
          type="checkbox"
          checked={data.fictionalConfirmed}
          onChange={(e) => setData((d) => ({ ...d, fictionalConfirmed: e.target.checked }))}
          className="mt-0.5 h-4 w-4 accent-accent"
        />
        <span>
          I confirm this is a <strong>fictional AI character</strong>. It isn&apos;t based on a real person, and I&apos;m not using anyone&apos;s likeness or voice without their consent.
        </span>
      </label>
      <FieldError issues={issues} field="fictionalConfirmed" />
      <p className="mt-3 text-xs text-muted">Everyone who meets this character will see that it&apos;s an AI. Your character is private until you choose to share it.</p>
    </div>
  );
}
