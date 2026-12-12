"use client";

import { createBrowserPreviewer, getVoicePreset, type VoicePreviewer } from "@samiam/voice-engine";
import { useCallback, useEffect, useRef, useState } from "react";

/** Browser-speech voice preview behind the VoicePreviewer interface (swappable for ElevenLabs samples later). */
export function useVoicePreview() {
  const previewer = useRef<VoicePreviewer | null>(null);
  const [available, setAvailable] = useState(false);
  const [playing, setPlaying] = useState<string | null>(null);

  useEffect(() => {
    const p = createBrowserPreviewer(window);
    previewer.current = p;
    setAvailable(p.isAvailable());
    return () => p.stop();
  }, []);

  const play = useCallback(async (presetId: string, text: string) => {
    const p = previewer.current;
    if (!p) return;
    if (playing === presetId) {
      p.stop();
      setPlaying(null);
      return;
    }
    setPlaying(presetId);
    try {
      await p.preview(getVoicePreset(presetId), text);
    } finally {
      setPlaying((cur) => (cur === presetId ? null : cur));
    }
  }, [playing]);

  return { available, playing, play };
}

export const previewLine = (name: string) =>
  "Hi, I'm " + (name.trim() || "your new character") + ". I'm an AI character, and it's nice to meet you.";

export function VoicePreviewButton({ presetId, name, label }: { presetId: string; name: string; label?: string }) {
  const { available, playing, play } = useVoicePreview();
  const isPlaying = playing === presetId;
  return (
    <div>
      <button
        type="button"
        disabled={!available}
        aria-label={(isPlaying ? "Stop " : "Preview ") + (label ?? "voice")}
        onClick={() => play(presetId, previewLine(name))}
        className="rounded-full border border-line bg-white px-4 py-2 text-sm font-medium transition hover:border-ink disabled:cursor-not-allowed disabled:opacity-50"
      >
        {isPlaying ? "■ Stop" : "▶ Preview"}
      </button>
      {!available && <p className="mt-1 text-xs text-muted">Voice preview isn&apos;t available in this browser.</p>}
    </div>
  );
}
