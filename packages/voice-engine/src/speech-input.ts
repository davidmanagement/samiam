export type SpeechInputError = "not-allowed" | "no-speech" | "network" | "unsupported" | "aborted" | "unknown";

export interface SpeechInputHandlers {
  /** Full transcript so far; final = the recognizer is done with this utterance. */
  onText(text: string, final: boolean): void;
  onEnd(): void;
  onError(error: SpeechInputError): void;
}

/** Speech-to-text. The browser implementation is free; a hosted engine can implement this later. */
export interface SpeechInput {
  readonly id: string;
  readonly supported: boolean;
  start(handlers: SpeechInputHandlers): void;
  stop(): void;
}

interface RecognitionResultLike {
  readonly isFinal: boolean;
  readonly 0: { transcript: string };
}

interface RecognitionEventLike {
  readonly results: ArrayLike<RecognitionResultLike>;
}

export interface RecognitionLike {
  lang: string;
  interimResults: boolean;
  continuous: boolean;
  onresult: ((event: RecognitionEventLike) => void) | null;
  onerror: ((event: { error?: string }) => void) | null;
  onend: (() => void) | null;
  start(): void;
  stop(): void;
}

type RecognitionCtor = new () => RecognitionLike;

export function speechErrorMessage(error: SpeechInputError): string {
  switch (error) {
    case "not-allowed":
      return "Microphone access was blocked. Allow it in your browser settings to use voice input.";
    case "no-speech":
      return "I didn't hear anything. Try again a little closer to the microphone.";
    case "network":
      return "Voice input needs a network connection in this browser.";
    case "unsupported":
      return "Voice input isn't supported in this browser. You can still type.";
    case "aborted":
      return "";
    default:
      return "Voice input stopped unexpectedly. You can still type.";
  }
}

function mapError(code: string | undefined): SpeechInputError {
  if (code === "not-allowed" || code === "service-not-allowed" || code === "audio-capture") return "not-allowed";
  if (code === "no-speech") return "no-speech";
  if (code === "network") return "network";
  if (code === "aborted") return "aborted";
  return "unknown";
}

export class BrowserSpeechInput implements SpeechInput {
  readonly id = "browser";
  readonly supported = true;
  private active: RecognitionLike | null = null;

  constructor(private readonly Recognition: RecognitionCtor, private readonly lang = "en-US") {}

  start(handlers: SpeechInputHandlers): void {
    this.stop();
    let recognition: RecognitionLike;
    try {
      recognition = new this.Recognition();
    } catch {
      handlers.onError("unsupported");
      handlers.onEnd();
      return;
    }
    recognition.lang = this.lang;
    recognition.interimResults = true;
    recognition.continuous = false;
    recognition.onresult = (event) => {
      let text = "";
      let final = true;
      for (let i = 0; i < event.results.length; i++) {
        text += event.results[i][0].transcript;
        if (!event.results[i].isFinal) final = false;
      }
      handlers.onText(text.trim(), final);
    };
    recognition.onerror = (event) => handlers.onError(mapError(event.error));
    recognition.onend = () => {
      if (this.active === recognition) this.active = null;
      handlers.onEnd();
    };
    this.active = recognition;
    try {
      recognition.start();
    } catch {
      this.active = null;
      handlers.onError("unknown");
      handlers.onEnd();
    }
  }

  stop(): void {
    const current = this.active;
    this.active = null;
    try {
      current?.stop();
    } catch {
      // already stopped
    }
  }
}

export const UNSUPPORTED_SPEECH_INPUT: SpeechInput = {
  id: "none",
  supported: false,
  start(handlers) {
    handlers.onError("unsupported");
    handlers.onEnd();
  },
  stop() {},
};

/** Uses SpeechRecognition (or the webkit-prefixed one) when present; otherwise a no-op that reports "unsupported". */
export function createBrowserSpeechInput(globalObject: unknown = globalThis): SpeechInput {
  const g = globalObject as { SpeechRecognition?: RecognitionCtor; webkitSpeechRecognition?: RecognitionCtor } | null | undefined;
  const Ctor = g?.SpeechRecognition ?? g?.webkitSpeechRecognition;
  return typeof Ctor === "function" ? new BrowserSpeechInput(Ctor) : UNSUPPORTED_SPEECH_INPUT;
}
