"use client";

import { useEffect, useRef, useState } from "react";

const TRANSCRIPT = [
  "Hi, I'm David Findley, the founder of SamIAm. Quick note up front: this video uses an AI version of my face and voice, made with my permission.",
  "SamIAm is where you create your own AI characters, and talk with them by text or by voice. Give a character a personality and a story, and it remembers your conversations. You can see what it remembers, and delete it any time.",
  "I built SamIAm around one idea: be honest about what AI is. Every character is clearly labeled as an AI, and says so if you ask. We protect your privacy, we require consent before anyone's likeness or voice is used, and for now it's for adults only.",
  "So, come make your first character. I can't wait to see what you create."
];

/**
 * Founder welcome video on the landing page.
 * Browsers block autoplay with sound, so the video starts muted and autoplays;
 * the first tap on "Tap for sound" unmutes it and restarts from the beginning.
 * If the browser refuses even muted autoplay, a play button is shown instead.
 */
export function WelcomeVideo() {
  const videoRef = useRef<HTMLVideoElement>(null);
  const [soundOn, setSoundOn] = useState(false);
  const [blocked, setBlocked] = useState(false);
  // The transcript is only put in the page once opened, so its text can't collide with other page text.
  const [transcriptOpen, setTranscriptOpen] = useState(false);

  useEffect(() => {
    const v = videoRef.current;
    if (!v) return;
    // React can omit the muted attribute during server rendering; set it before trying to play.
    v.defaultMuted = true;
    v.muted = true;
    const p = v.play();
    if (p && typeof p.catch === "function") {
      p.then(() => setBlocked(false)).catch(() => setBlocked(true));
    }
  }, []);

  const enableSound = () => {
    const v = videoRef.current;
    if (!v) return;
    v.muted = false;
    v.currentTime = 0;
    setSoundOn(true);
    setBlocked(false);
    const p = v.play();
    if (p && typeof p.catch === "function") p.catch(() => setBlocked(true));
  };

  const startPlayback = () => {
    const v = videoRef.current;
    if (!v) return;
    // A tap is a user gesture, so playback with sound is allowed here.
    v.muted = false;
    v.currentTime = 0;
    setSoundOn(true);
    const p = v.play();
    if (p && typeof p.then === "function") {
      p.then(() => setBlocked(false)).catch(() => {
        v.muted = true;
        setSoundOn(false);
        v.play().then(() => setBlocked(false)).catch(() => setBlocked(true));
      });
    }
  };

  return (
    <figure className="mx-auto w-full max-w-[480px]" data-testid="welcome-video">
      <div className="relative overflow-hidden rounded-[2rem] border border-line bg-ink shadow-[0_30px_80px_-30px_rgba(22,20,26,0.35)]">
        <video
          ref={videoRef}
          className="block aspect-square w-full bg-ink object-cover"
          src="/welcome.mp4"
          poster="/welcome-poster.jpg"
          autoPlay
          muted
          playsInline
          preload="auto"
          controls={soundOn}
          aria-label="Welcome video from founder David Findley (AI-generated avatar and voice)"
        />
        {!soundOn && !blocked && (
          <button
            type="button"
            onClick={enableSound}
            className="absolute bottom-4 left-1/2 inline-flex -translate-x-1/2 items-center gap-2 rounded-full bg-white/95 px-5 py-2.5 text-sm font-medium text-ink shadow-lg hover:bg-white"
          >
            <svg aria-hidden="true" viewBox="0 0 24 24" className="h-5 w-5" fill="currentColor">
              <path d="M3 9v6h4l5 5V4L7 9H3zm13.5 3a4.5 4.5 0 0 0-2.5-4.03v8.05A4.5 4.5 0 0 0 16.5 12zM14 3.23v2.06a7 7 0 0 1 0 13.42v2.06a9 9 0 0 0 0-17.54z" />
            </svg>
            Tap for sound
          </button>
        )}
        {blocked && (
          <button
            type="button"
            onClick={startPlayback}
            aria-label="Play welcome video with sound"
            className="absolute inset-0 flex items-center justify-center bg-ink/30"
          >
            <span className="inline-flex items-center gap-2 rounded-full bg-white/95 px-5 py-2.5 text-sm font-medium text-ink shadow-lg">
              <span aria-hidden="true">▶</span> Play with sound
            </span>
          </button>
        )}
      </div>
      <figcaption className="mt-3 text-center text-xs text-muted">
        AI-generated avatar and voice of founder David Findley, used with his permission.
      </figcaption>
      <details className="mt-2 text-sm text-muted" onToggle={(e) => setTranscriptOpen(e.currentTarget.open)}>
        <summary className="cursor-pointer text-center text-xs font-medium text-ink">Read transcript</summary>
        {transcriptOpen && (
          <div className="mt-3 space-y-2 rounded-2xl border border-line bg-white/70 p-4 leading-relaxed">
            {TRANSCRIPT.map((para) => (
              <p key={para.slice(0, 24)}>{para}</p>
            ))}
          </div>
        )}
      </details>
    </figure>
  );
}
