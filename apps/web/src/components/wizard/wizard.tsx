"use client";

import {
  STEPS,
  deriveTraits,
  validateCharacterInput,
  validateStep,
  type StepId,
  type ValidationIssue,
} from "@samiam/character-engine";
import type { CharacterInput } from "@samiam/shared";
import { AiBadge } from "@samiam/ui";
import { getVoicePreset } from "@samiam/voice-engine";
import Link from "next/link";
import { useEffect, useRef, useState, useTransition } from "react";
import { saveCharacterAction } from "@/app/actions/characters";
import { CharacterAvatar } from "@/components/character-avatar";
import { AppearanceStep, BehaviorStep, NameStep, PersonalityStep, ReviewStep, StoryStep, VoiceStep } from "./steps";

export function CharacterWizard({ mode, characterId, initial }: { mode: "create" | "edit"; characterId?: string; initial: CharacterInput }) {
  const [data, setDataState] = useState<CharacterInput>(initial);
  const [index, setIndex] = useState(0);
  const [furthest, setFurthest] = useState(mode === "edit" ? STEPS.length - 1 : 0);
  const [issues, setIssues] = useState<ValidationIssue[]>([]);
  const [serverError, setServerError] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();
  const heading = useRef<HTMLHeadingElement>(null);
  const first = useRef(true);

  const step = STEPS[index];
  const isLast = index === STEPS.length - 1;

  useEffect(() => {
    if (first.current) {
      first.current = false;
      return;
    }
    heading.current?.focus();
    window.scrollTo({ top: 0 });
  }, [index]);

  const setData = (updater: (d: CharacterInput) => CharacterInput) => {
    setDataState(updater);
    setIssues([]);
    setServerError(null);
  };

  const goTo = (i: number) => {
    setIndex(i);
    setFurthest((f) => Math.max(f, i));
    setIssues([]);
  };
  const goToStep = (id: StepId) => goTo(STEPS.findIndex((s) => s.id === id));

  const save = () => {
    const result = validateCharacterInput(data);
    if (!result.ok) {
      setIssues(result.issues);
      goToStep(result.issues[0].step);
      setIssues(result.issues);
      return;
    }
    setServerError(null);
    startTransition(async () => {
      const res = await saveCharacterAction(characterId ?? null, data);
      if (res?.error) {
        setServerError(res.error);
        if (res.issues?.length) {
          goToStep(res.issues[0].step);
          setIssues(res.issues);
        }
      }
    });
  };

  const onSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (isLast) return save();
    const found = validateStep(data, step.id);
    if (found.length) return setIssues(found);
    goTo(index + 1);
  };

  const visibleIssues = issues.filter((i) => i.step === step.id);
  const props = { data, setData, issues: visibleIssues };
  const traits = deriveTraits(data.personality.sliders);

  return (
    <form onSubmit={onSubmit} noValidate className="pb-4">
      <div className="mb-8">
        <Link href={mode === "edit" && characterId ? "/characters/" + characterId : "/dashboard"} className="text-sm text-muted hover:text-ink">
          ← {mode === "edit" ? "Cancel and go back" : "Back to characters"}
        </Link>
        <h1 className="mt-3 font-display text-4xl">{mode === "edit" ? "Edit character" : "Create a character"}</h1>

        <p className="mt-4 text-sm text-muted md:hidden" data-testid="step-counter">
          Step {index + 1} of {STEPS.length} · {step.label}
        </p>
        <div className="mt-2 h-1.5 overflow-hidden rounded-full bg-line md:hidden" aria-hidden>
          <div className="h-full rounded-full bg-accent transition-all" style={{ width: ((index + 1) / STEPS.length) * 100 + "%" }} />
        </div>
        <ol className="mt-6 hidden gap-2 md:flex" aria-label="Steps">
          {STEPS.map((s, i) => {
            const reachable = i <= furthest;
            const current = i === index;
            return (
              <li key={s.id} className="flex-1">
                <button
                  type="button"
                  disabled={!reachable}
                  aria-current={current ? "step" : undefined}
                  onClick={() => goTo(i)}
                  data-state={current ? "current" : reachable ? "done" : "upcoming"}
                  className={
                    "w-full rounded-full border px-3 py-2 text-sm font-medium " +
                    (current
                      ? "border-ink bg-ink text-paper"
                      : reachable
                        ? "border-accent/40 bg-accent-soft text-ink hover:border-accent"
                        : "border-line bg-transparent text-muted")
                  }
                >
                  <span aria-hidden className={"mr-1.5 text-xs " + (current ? "text-paper/70" : reachable ? "text-accent" : "")}>
                    {reachable && !current ? "✓" : i + 1}
                  </span>
                  {s.label}
                </button>
              </li>
            );
          })}
        </ol>
      </div>

      <div className="grid gap-8 lg:grid-cols-[1fr_300px]">
        <section className="min-w-0 lg:order-1">
          <h2 ref={heading} tabIndex={-1} className="font-display text-3xl outline-none">
            {step.title}
          </h2>
          <p className="mt-2 text-muted">{step.hint}</p>

          {(serverError || visibleIssues.length > 1) && (
            <div role="alert" data-testid="wizard-error" className="mt-6 rounded-2xl bg-[#fdecea] px-5 py-4 text-sm text-[#8a1c12]">
              {serverError && <p>{serverError}</p>}
              {!serverError && (
                <ul className="list-disc pl-5">
                  {visibleIssues.map((i, n) => (
                    <li key={n}>{i.message}</li>
                  ))}
                </ul>
              )}
            </div>
          )}

          <div className="mt-8">
            {step.id === "name" && <NameStep {...props} />}
            {step.id === "appearance" && <AppearanceStep {...props} />}
            {step.id === "voice" && <VoiceStep {...props} />}
            {step.id === "personality" && <PersonalityStep {...props} />}
            {step.id === "story" && <StoryStep {...props} />}
            {step.id === "behavior" && <BehaviorStep {...props} />}
            {step.id === "review" && <ReviewStep {...props} goTo={goToStep} />}
          </div>

          <div className="sticky bottom-0 -mx-6 mt-10 flex items-center justify-between gap-3 border-t border-line bg-paper/90 px-6 py-4 backdrop-blur">
            <button
              type="button"
              disabled={index === 0 || pending}
              onClick={() => goTo(index - 1)}
              className="rounded-full border border-line bg-white px-6 py-3 text-sm font-medium transition hover:border-ink disabled:invisible"
            >
              Back
            </button>
            <button
              type="submit"
              disabled={pending}
              className="rounded-full bg-ink px-8 py-3 text-sm font-medium text-paper transition hover:bg-accent disabled:opacity-60"
            >
              {pending ? "Saving…" : isLast ? (mode === "edit" ? "Save changes" : "Create character") : "Continue"}
            </button>
          </div>
        </section>

        <aside className="order-first lg:order-2" aria-label="Live preview">
          <div data-testid="wizard-preview" className="flex items-center gap-4 rounded-3xl border border-line bg-white p-4 lg:sticky lg:top-6 lg:flex-col lg:items-center lg:p-6 lg:text-center">
            <CharacterAvatar name={data.name || "Your character"} appearance={data.appearance} size={96} decorative className="h-16 w-16 lg:h-28 lg:w-28" />
            <div className="min-w-0">
              <p className="truncate font-display text-xl lg:text-2xl">{data.name.trim() || "Your character"}</p>
              <AiBadge className="mt-1" />
              {data.tagline && <p className="mt-2 hidden text-sm text-muted lg:block">{data.tagline}</p>}
              <div className="mt-3 hidden flex-wrap justify-center gap-1.5 lg:flex">
                {traits.map((t) => (
                  <span key={t} className="rounded-full bg-paper px-2.5 py-1 text-xs text-muted">
                    {t}
                  </span>
                ))}
              </div>
              <p className="mt-3 hidden text-xs text-muted lg:block">Voice: {getVoicePreset(data.voice.presetId).label}</p>
            </div>
          </div>
        </aside>
      </div>
    </form>
  );
}
