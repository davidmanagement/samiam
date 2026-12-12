"use client";

import {
  createBrowserPreviewer,
  createBrowserSpeechInput,
  getVoicePreset,
  speechErrorMessage,
  type SpeechInput,
  type VoicePreviewer,
} from "@samiam/voice-engine";
import { useCallback, useEffect, useRef, useState } from "react";

/** Must match TTS_MAX_CHARS on the server; longer texts go straight to browser speech. */
const TTS_MAX_CHARS = 600;

/**
 * What the server voice may speak: a saved AI reply (by id) or the fixed preview line. The browser never sends
 * text to /api/tts, so nobody can make the founder's cloned voice say their own words (D-039).
 */
export type SpeechSource = { conversationId: string; messageId: string } | { preview: true };

/**
 * Shared player: tries the server's ElevenLabs voice (/api/tts) first and falls back silently to browser speech
 * when the route is unconfigured, errors, hits the daily cap, or the audio can't play.
 */
export function createVoicePlayer() {
  let previewer: VoicePreviewer | null = null;
  let audio: HTMLAudioElement | null = null;
  let objectUrl: string | null = null;
  let controller: AbortController | null = null;
  let finishAudio: (() => void) | null = null;
  // Once the server says ElevenLabs isn't configured, stop asking for this page load.
  let serverVoiceOff = false;
  let generation = 0;

  const browser = () => (previewer ??= createBrowserPreviewer(window));

  function releaseAudio() {
    if (audio) {
      audio.pause();
      audio.removeAttribute("src");
      audio = null;
    }
    if (objectUrl) {
      URL.revokeObjectURL(objectUrl);
      objectUrl = null;
    }
    const done = finishAudio;
    finishAudio = null;
    done?.();
  }

  function stop() {
    generation++;
    controller?.abort();
    controller = null;
    releaseAudio();
    previewer?.stop();
  }

  /** iOS only lets audio that was started during a tap play later; unlock an element inside the tap. */
  function unlock() {
    if (audio) return;
    try {
      const a = new Audio();
      a.preload = "auto";
      audio = a;
    } catch {
      audio = null;
    }
  }

  async function fetchSpeech(text: string, source: SpeechSource | null, gen: number): Promise<Blob | null> {
    if (!source || serverVoiceOff || text.length > TTS_MAX_CHARS) return null;
    controller = new AbortController();
    const timer = setTimeout(() => controller?.abort(), 25000);
    try {
      const res = await fetch("/api/tts", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(source),
        signal: controller.signal,
      });
      if (res.status === 503) serverVoiceOff = true;
      if (!res.ok || !(res.headers.get("content-type") ?? "").startsWith("audio/")) return null;
      const blob = await res.blob();
      return blob.size > 0 && gen === generation ? blob : null;
    } catch {
      return null;
    } finally {
      clearTimeout(timer);
    }
  }

  function playBlob(blob: Blob): Promise<boolean> {
    return new Promise<boolean>((resolve) => {
      const a = audio ?? new Audio();
      audio = a;
      objectUrl = URL.createObjectURL(blob);
      let started = false;
      finishAudio = () => resolve(started);
      a.onended = () => {
        started = true;
        releaseAudio();
      };
      a.onerror = () => releaseAudio();
      a.src = objectUrl;
      a.play().then(
        () => {
          started = true;
        },
        () => releaseAudio(),
      );
    });
  }

  /** Speaks text. Resolves when playback ends (or fails). The server voice is used only for a SpeechSource. */
  async function speak(presetId: string, text: string, source: SpeechSource | null = null) {
    stop();
    const gen = generation;
    unlock();
    const blob = await fetchSpeech(text.trim(), source, gen);
    if (gen !== generation) return;
    if (blob) {
      const played = await playBlob(blob);
      if (played || gen !== generation) return;
    }
    if (audio && !audio.src) audio = null;
    const p = browser();
    if (!p.isAvailable()) return;
    try {
      await p.preview(getVoicePreset(presetId), text);
    } catch {
      // speech failed; nothing else to do
    }
  }

  return {
    speak,
    stop,
    browserAvailable: () => browser().isAvailable(),
  };
}

type VoicePlayer = ReturnType<typeof createVoicePlayer>;

function useVoicePlayer() {
  const player = useRef<VoicePlayer | null>(null);
  const get = useCallback(() => (player.current ??= createVoicePlayer()), []);
  useEffect(() => () => player.current?.stop(), []);
  return get;
}

/**
 * Read-aloud for chat replies: ElevenLabs through /api/tts when available, browser speech otherwise.
 * Availability follows browser speech support, so the fallback always exists when the buttons are enabled.
 */
export function useReadAloud(presetId: string, conversationId: string) {
  const get = useVoicePlayer();
  const [available, setAvailable] = useState<boolean | null>(null);
  const [playingId, setPlayingId] = useState<string | null>(null);
  const playingRef = useRef<string | null>(null);

  useEffect(() => {
    const p = get();
    setAvailable(p.browserAvailable());
  }, [get]);

  const toggle = useCallback(
    async (id: string, text: string) => {
      const p = get();
      if (playingRef.current === id) {
        p.stop();
        playingRef.current = null;
        setPlayingId(null);
        return;
      }
      playingRef.current = id;
      setPlayingId(id);
      await p.speak(presetId, text, { conversationId, messageId: id });
      if (playingRef.current === id) {
        playingRef.current = null;
        setPlayingId(null);
      }
    },
    [get, presetId, conversationId],
  );

  return { available, playingId, toggle };
}

/** Speech-to-text through the SpeechInput interface. Degrades to "unsupported" when the browser lacks it. */
export function useSpeechToText(onText: (text: string, final: boolean) => void) {
  const input = useRef<SpeechInput | null>(null);
  const [supported, setSupported] = useState<boolean | null>(null);
  const [listening, setListening] = useState(false);
  const [error, setError] = useState("");
  const handler = useRef(onText);
  handler.current = onText;

  useEffect(() => {
    const s = createBrowserSpeechInput(window);
    input.current = s;
    setSupported(s.supported);
    return () => s.stop();
  }, []);

  const toggle = useCallback(() => {
    const s = input.current;
    if (!s || !s.supported) return;
    if (listening) {
      s.stop();
      setListening(false);
      return;
    }
    setError("");
    setListening(true);
    s.start({
      onText: (text, final) => handler.current(text, final),
      onEnd: () => setListening(false),
      onError: (e) => setError(speechErrorMessage(e)),
    });
  }, [listening]);

  return { supported, listening, error, toggle };
}

/** Plays one sample at a time (character page voice preview): ElevenLabs first, browser speech as the fallback. */
export function useAiVoicePreview() {
  const get = useVoicePlayer();
  const [available, setAvailable] = useState(false);
  const [playing, setPlaying] = useState<string | null>(null);
  const playingRef = useRef<string | null>(null);

  useEffect(() => {
    setAvailable(get().browserAvailable());
  }, [get]);

  const play = useCallback(
    async (presetId: string, text: string) => {
      const p = get();
      if (playingRef.current === presetId) {
        p.stop();
        playingRef.current = null;
        setPlaying(null);
        return;
      }
      playingRef.current = presetId;
      setPlaying(presetId);
      await p.speak(presetId, text, { preview: true });
      if (playingRef.current === presetId) {
        playingRef.current = null;
        setPlaying(null);
      }
    },
    [get],
  );

  return { available, playing, play };
}
