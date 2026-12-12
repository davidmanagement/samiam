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

/** Read-aloud through the VoicePreviewer interface (browser speech today; swappable for ElevenLabs later). */
export function useReadAloud(presetId: string) {
  const previewer = useRef<VoicePreviewer | null>(null);
  const [available, setAvailable] = useState<boolean | null>(null);
  const [playingId, setPlayingId] = useState<string | null>(null);

  useEffect(() => {
    const p = createBrowserPreviewer(window);
    previewer.current = p;
    setAvailable(p.isAvailable());
    return () => p.stop();
  }, []);

  const toggle = useCallback(
    async (id: string, text: string) => {
      const p = previewer.current;
      if (!p || !p.isAvailable()) return;
      if (playingId === id) {
        p.stop();
        setPlayingId(null);
        return;
      }
      setPlayingId(id);
      try {
        await p.preview(getVoicePreset(presetId), text);
      } catch {
        // speech failed; just reset the button
      } finally {
        setPlayingId((cur) => (cur === id ? null : cur));
      }
    },
    [playingId, presetId],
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
