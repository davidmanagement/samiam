"use client";

import { useAiVoicePreview } from "@/components/chat/use-voice";

/** Voice preview: ElevenLabs through /api/tts when configured, otherwise the browser's built-in speech. */
export const useVoicePreview = useAiVoicePreview;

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
