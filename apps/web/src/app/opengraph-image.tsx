import { ImageResponse } from "next/og";

export const alt = "SamIAm: create AI personalities, honestly";
export const size = { width: 1200, height: 630 };
export const contentType = "image/png";

export default function OpengraphImage() {
  return new ImageResponse(
    (
      <div
        style={{
          width: "100%",
          height: "100%",
          display: "flex",
          flexDirection: "column",
          justifyContent: "space-between",
          padding: 72,
          background: "linear-gradient(135deg, #f6f3ee 0%, #ece8ff 60%, #fde3d8 100%)",
          color: "#16141a",
          fontFamily: "serif",
        }}
      >
        <div style={{ display: "flex", fontSize: 56 }}>
          Sam<span style={{ color: "#5b3df5", fontStyle: "italic" }}>I</span>Am
        </div>
        <div style={{ display: "flex", flexDirection: "column" }}>
          <div style={{ fontSize: 84, lineHeight: 1.05, maxWidth: 1000 }}>Create someone worth talking to.</div>
          <div style={{ marginTop: 28, fontSize: 32, color: "#6b6672", fontFamily: "sans-serif" }}>
            AI personalities with their own look, voice, story and memory. Always labeled as AI.
          </div>
        </div>
        <div style={{ display: "flex", gap: 16, fontSize: 26, fontFamily: "sans-serif" }}>
          <span style={{ background: "#5b3df5", color: "white", padding: "8px 20px", borderRadius: 999 }}>AI character</span>
          <span style={{ padding: "8px 0", color: "#6b6672" }}>Free plan · Plus $9.99 · Pro $24.99</span>
        </div>
      </div>
    ),
    size,
  );
}
