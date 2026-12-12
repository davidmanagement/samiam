import { ProviderRegistry, err, ok, type Result } from "@samiam/shared";

export interface VoiceProfile {
  id: string;
  label: string;
  provider: string;
  /** True when the voice is cloned from a real person's recordings. */
  isCloned: boolean;
  /** Reference to the documented consent of the person whose voice was cloned. */
  consentReference?: string;
}

export interface SynthesisRequest {
  voiceId: string;
  text: string;
  format?: "mp3" | "wav";
}

export interface SynthesisResult {
  audio: Uint8Array;
  mimeType: string;
  characters: number;
}

/** Any TTS vendor (ElevenLabs, OpenAI, browser speech, open-source models...) implements this. */
export interface VoiceProvider {
  readonly id: string;
  listVoices(): Promise<VoiceProfile[]>;
  synthesize(request: SynthesisRequest): Promise<SynthesisResult>;
}

/** Humility Code: a cloned voice may only be used with documented consent. */
export function assertVoiceConsent(voice: VoiceProfile): Result<VoiceProfile> {
  if (voice.isCloned && !voice.consentReference?.trim()) {
    return err("Cloned voices require the speaker's documented consent.");
  }
  return ok(voice);
}

/** Development provider: returns no audio and costs nothing. */
export class SilentVoiceProvider implements VoiceProvider {
  readonly id = "silent";

  async listVoices(): Promise<VoiceProfile[]> {
    return [{ id: "silent-default", label: "Silent (dev)", provider: this.id, isCloned: false }];
  }

  async synthesize(request: SynthesisRequest): Promise<SynthesisResult> {
    return { audio: new Uint8Array(0), mimeType: request.format === "mp3" ? "audio/mpeg" : "audio/wav", characters: request.text.length };
  }
}

// ---------------- Voice presets (provider-neutral) ----------------

export type VoiceLean = "feminine" | "masculine" | "neutral";

/**
 * A voice "character" a creator can pick. Presets are provider-neutral: the browser
 * previewer maps them to pitch/rate on whatever system voice is available, and a future
 * ElevenLabs provider can map the same ids to real voice ids.
 */
export interface VoicePreset {
  id: string;
  label: string;
  description: string;
  lean: VoiceLean;
  pitch: number;
  rate: number;
}

export const VOICE_PRESETS: readonly VoicePreset[] = [
  { id: "warm-storyteller", label: "Warm Storyteller", description: "Low, unhurried and cozy", lean: "feminine", pitch: 0.9, rate: 0.9 },
  { id: "bright-guide", label: "Bright Guide", description: "Upbeat, clear and encouraging", lean: "feminine", pitch: 1.2, rate: 1.05 },
  { id: "steady-mentor", label: "Steady Mentor", description: "Calm, grounded and reassuring", lean: "masculine", pitch: 0.8, rate: 0.92 },
  { id: "easygoing-friend", label: "Easygoing Friend", description: "Relaxed and chatty", lean: "masculine", pitch: 1.0, rate: 1.05 },
  { id: "crisp-professional", label: "Crisp Professional", description: "Clear, polished and efficient", lean: "neutral", pitch: 1.0, rate: 1.0 },
  { id: "gentle-whisper", label: "Gentle Whisper", description: "Soft and soothing", lean: "feminine", pitch: 0.95, rate: 0.85 },
  { id: "bold-narrator", label: "Bold Narrator", description: "Deep and dramatic", lean: "masculine", pitch: 0.7, rate: 0.95 },
  { id: "playful-sprite", label: "Playful Sprite", description: "High, quick and cheerful", lean: "neutral", pitch: 1.5, rate: 1.15 },
];

export const DEFAULT_VOICE_PRESET_ID = "warm-storyteller";

export const isVoicePreset = (id: string) => VOICE_PRESETS.some((v) => v.id === id);

export function getVoicePreset(id: string): VoicePreset {
  return VOICE_PRESETS.find((v) => v.id === id) ?? VOICE_PRESETS[0];
}

/** Provider id used for preset voices that are previewed with the browser's built-in speech. */
export const BROWSER_VOICE_PROVIDER_ID = "browser";

/** Lists the preset voices. Browser speech can't be rendered to audio bytes on the server, so synthesize() refuses. */
export class BrowserVoiceProvider implements VoiceProvider {
  readonly id = BROWSER_VOICE_PROVIDER_ID;

  async listVoices(): Promise<VoiceProfile[]> {
    return VOICE_PRESETS.map((v) => ({ id: v.id, label: v.label, provider: this.id, isCloned: false }));
  }

  async synthesize(): Promise<SynthesisResult> {
    throw new Error("Browser voices can only be previewed in the browser. Use a server voice provider for audio files.");
  }
}

export function createVoiceRegistry(): ProviderRegistry<VoiceProvider> {
  return new ProviderRegistry<VoiceProvider>("voice").register(new SilentVoiceProvider()).register(new BrowserVoiceProvider());
}

// ---------------- Previewing ----------------

/** Plays a short sample of a preset. Browser speech today; an ElevenLabs sample player can implement the same interface later. */
export interface VoicePreviewer {
  readonly id: string;
  isAvailable(): boolean;
  preview(preset: VoicePreset, text: string): Promise<void>;
  stop(): void;
}

export interface SystemVoiceLike {
  name: string;
  lang: string;
}

export interface UtteranceLike {
  text: string;
  pitch: number;
  rate: number;
  lang: string;
  voice: unknown;
  onend: (() => void) | null;
  onerror: (() => void) | null;
}

export interface SpeechSynthesisLike {
  speak(utterance: never): void;
  cancel(): void;
  getVoices(): SystemVoiceLike[];
}

const FEMININE = /female|woman|samantha|victoria|karen|moira|tessa|fiona|zira|hazel|susan|serena|allison|ava\b|joanna|salli|kendra|kimberly|emma|libby|sonia|aria|jenny/i;
const MASCULINE = /\bmale\b|daniel|\balex\b|fred|david|mark\b|george|guy\b|james|oliver|\btom\b|aaron|arthur|brian|ryan|matthew|eric|roger/i;

/** Picks the best-matching system voice: English first, then a name hint for the preset's lean. */
export function pickBrowserVoice<T extends SystemVoiceLike>(voices: T[], lean: VoiceLean): T | undefined {
  const english = voices.filter((v) => v.lang.toLowerCase().startsWith("en"));
  const pool = english.length ? english : voices;
  if (lean === "feminine") return pool.find((v) => FEMININE.test(v.name)) ?? pool[0];
  if (lean === "masculine") return pool.find((v) => !FEMININE.test(v.name) && MASCULINE.test(v.name)) ?? pool[0];
  return pool[0];
}

const PREVIEW_TIMEOUT_MS = 15000;

export class BrowserSpeechPreviewer implements VoicePreviewer {
  readonly id = BROWSER_VOICE_PROVIDER_ID;

  constructor(
    private readonly synth: SpeechSynthesisLike | undefined,
    private readonly makeUtterance: (text: string) => UtteranceLike,
  ) {}

  isAvailable(): boolean {
    return Boolean(this.synth);
  }

  preview(preset: VoicePreset, text: string): Promise<void> {
    const synth = this.synth;
    if (!synth) return Promise.reject(new Error("Voice preview isn't available in this browser."));
    synth.cancel();
    const utterance = this.makeUtterance(text);
    utterance.pitch = preset.pitch;
    utterance.rate = preset.rate;
    utterance.lang = "en-US";
    utterance.voice = pickBrowserVoice(synth.getVoices(), preset.lean) ?? null;
    return new Promise<void>((resolve) => {
      // Longer replies get more time (about 90 ms per character) before we stop waiting.
      const timer = setTimeout(resolve, Math.max(PREVIEW_TIMEOUT_MS, text.length * 90));
      const done = () => {
        clearTimeout(timer);
        resolve();
      };
      utterance.onend = done;
      utterance.onerror = done;
      synth.speak(utterance as never);
    });
  }

  stop(): void {
    this.synth?.cancel();
  }
}

/** Builds a previewer from a global object (window). Safe on servers: returns an unavailable previewer. */
export function createBrowserPreviewer(globalObject: unknown = globalThis): VoicePreviewer {
  const g = globalObject as { speechSynthesis?: SpeechSynthesisLike; SpeechSynthesisUtterance?: new (text: string) => UtteranceLike };
  const Utterance = g.SpeechSynthesisUtterance;
  if (!g.speechSynthesis || !Utterance) return new BrowserSpeechPreviewer(undefined, () => { throw new Error("unavailable"); });
  return new BrowserSpeechPreviewer(g.speechSynthesis, (text) => new Utterance(text));
}

export * from "./speech-input";
