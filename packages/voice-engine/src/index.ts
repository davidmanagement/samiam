import { err, ok, type Result } from "@samiam/shared";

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
