import {
  AVATAR_BACKDROPS,
  AVATAR_PALETTES,
  AVATAR_PRESETS,
  PresetAvatarProvider,
  avatarDataUri,
  renderAvatarSvg,
} from "@samiam/avatar-engine";
import {
  BrowserSpeechPreviewer,
  VOICE_PRESETS,
  createBrowserPreviewer,
  getVoicePreset,
  pickBrowserVoice,
  type UtteranceLike,
} from "@samiam/voice-engine";
import { describe, expect, it } from "vitest";

describe("avatar presets", () => {
  it("renders every preset x palette x backdrop as valid, safe, AI-badged SVG", () => {
    for (const preset of AVATAR_PRESETS)
      for (const palette of AVATAR_PALETTES)
        for (const backdrop of AVATAR_BACKDROPS) {
          const svg = renderAvatarSvg({ name: "X", presetId: preset.id, paletteId: palette.id, backdrop: backdrop.id });
          expect(svg.startsWith("<svg")).toBe(true);
          expect(svg.endsWith("</svg>")).toBe(true);
          expect(svg).toContain(">AI<");
          expect(svg).not.toMatch(/<script|<image|href=|onload/i);
        }
  });
  it("is deterministic, differs between presets, and falls back safely for unknown ids", () => {
    const a = renderAvatarSvg({ name: "A", presetId: "prism", paletteId: "ocean", backdrop: "dark" });
    expect(a).toBe(renderAvatarSvg({ name: "B", presetId: "prism", paletteId: "ocean", backdrop: "dark" }));
    expect(a).not.toBe(renderAvatarSvg({ name: "A", presetId: "bloom", paletteId: "ocean", backdrop: "dark" }));
    expect(renderAvatarSvg({ name: "A", presetId: "<evil>", paletteId: "nope" })).toContain(">AI<");
  });
  it("encodes as a data URI and works through the provider interface", async () => {
    const r = await new PresetAvatarProvider().render({ name: "A", presetId: "wisp" });
    expect(r.isAiGenerated).toBe(true);
    expect(avatarDataUri(r.data)).toMatch(/^data:image\/svg\+xml;utf8,%3Csvg/);
  });
});

describe("voice presets and previewer", () => {
  const voices = [
    { name: "Google Deutsch", lang: "de-DE" },
    { name: "Microsoft Zira (female)", lang: "en-US" },
    { name: "Microsoft David", lang: "en-US" },
    { name: "Other English", lang: "en-GB" },
  ];
  it("has unique, well-formed presets", () => {
    expect(new Set(VOICE_PRESETS.map((v) => v.id)).size).toBe(VOICE_PRESETS.length);
    for (const v of VOICE_PRESETS) {
      expect(v.pitch).toBeGreaterThan(0);
      expect(v.pitch).toBeLessThanOrEqual(2);
      expect(v.rate).toBeGreaterThan(0);
    }
    expect(getVoicePreset("nope").id).toBe(VOICE_PRESETS[0].id);
  });
  it("prefers English voices that fit the preset's lean", () => {
    expect(pickBrowserVoice(voices, "feminine")?.name).toContain("Zira");
    expect(pickBrowserVoice(voices, "masculine")?.name).toContain("David");
    expect(pickBrowserVoice([{ name: "Solo", lang: "fr-FR" }], "neutral")?.name).toBe("Solo");
    expect(pickBrowserVoice([], "neutral")).toBeUndefined();
  });
  it("speaks with the preset's pitch and rate, and resolves when speech ends", async () => {
    const spoken: UtteranceLike[] = [];
    let cancelled = 0;
    const synth = {
      speak: (u: UtteranceLike) => {
        spoken.push(u);
        queueMicrotask(() => u.onend?.());
      },
      cancel: () => void cancelled++,
      getVoices: () => voices,
    };
    const previewer = new BrowserSpeechPreviewer(synth as never, (text) => ({ text, pitch: 1, rate: 1, lang: "", voice: null, onend: null, onerror: null }));
    const preset = getVoicePreset("bold-narrator");
    await previewer.preview(preset, "Hello");
    expect(spoken).toHaveLength(1);
    expect(spoken[0]).toMatchObject({ text: "Hello", pitch: preset.pitch, rate: preset.rate, lang: "en-US" });
    expect(cancelled).toBe(1);
    previewer.stop();
    expect(cancelled).toBe(2);
  });
  it("reports unavailable (and rejects) when the browser has no speech synthesis", async () => {
    const previewer = createBrowserPreviewer({});
    expect(previewer.isAvailable()).toBe(false);
    await expect(previewer.preview(getVoicePreset("bright-guide"), "x")).rejects.toThrow(/isn't available/);
  });
});
