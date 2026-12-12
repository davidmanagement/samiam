import type { Backdrop } from "@samiam/shared";

export interface AvatarPreset {
  id: string;
  label: string;
  description: string;
}

export interface AvatarPalette {
  id: string;
  label: string;
  /** Primary, secondary, highlight. */
  colors: [string, string, string];
}

export const AVATAR_PRESETS: readonly AvatarPreset[] = [
  { id: "orb", label: "Orb", description: "A calm, glowing sphere" },
  { id: "aurora", label: "Aurora", description: "Soft, flowing light" },
  { id: "prism", label: "Prism", description: "Bright, sharp facets" },
  { id: "bloom", label: "Bloom", description: "Layered petals" },
  { id: "horizon", label: "Horizon", description: "Sun over rolling hills" },
  { id: "mosaic", label: "Mosaic", description: "A playful tile pattern" },
  { id: "wisp", label: "Wisp", description: "Drifting ribbons" },
  { id: "silhouette", label: "Silhouette", description: "A faceless, illustrated figure" },
];

export const AVATAR_PALETTES: readonly AvatarPalette[] = [
  { id: "twilight", label: "Twilight", colors: ["#5b3df5", "#e8613c", "#ffd7a8"] },
  { id: "sunset", label: "Sunset", colors: ["#ff7a59", "#ffb347", "#ffe3b3"] },
  { id: "ocean", label: "Ocean", colors: ["#0ea5e9", "#2563eb", "#bae6fd"] },
  { id: "forest", label: "Forest", colors: ["#16a34a", "#065f46", "#bbf7d0"] },
  { id: "berry", label: "Berry", colors: ["#db2777", "#7c3aed", "#fbcfe8"] },
  { id: "citrus", label: "Citrus", colors: ["#84cc16", "#f59e0b", "#fef08a"] },
  { id: "blush", label: "Blush", colors: ["#fb7185", "#f9a8d4", "#ffe4e6"] },
  { id: "graphite", label: "Graphite", colors: ["#475569", "#1e293b", "#cbd5e1"] },
];

export const AVATAR_BACKDROPS: readonly { id: Backdrop; label: string }[] = [
  { id: "soft", label: "Soft" },
  { id: "vivid", label: "Vivid" },
  { id: "dark", label: "Dark" },
];

export const DEFAULT_AVATAR = { presetId: "orb", paletteId: "twilight", backdrop: "soft" as Backdrop };

export const isAvatarPreset = (id: string) => AVATAR_PRESETS.some((p) => p.id === id);
export const isAvatarPalette = (id: string) => AVATAR_PALETTES.some((p) => p.id === id);
export const isBackdrop = (id: string): id is Backdrop => AVATAR_BACKDROPS.some((b) => b.id === id);

export interface AvatarSpec {
  name: string;
  presetId?: string;
  paletteId?: string;
  backdrop?: Backdrop;
  /** Legacy two-color override used by the initials provider. */
  palette?: [string, string];
}

export interface AvatarResult {
  kind: "svg" | "image-url" | "video-stream";
  data: string;
  /** Every avatar produced by SamIAm is synthetic and labeled as such. */
  isAiGenerated: true;
}

/** Image generation, 3D, or real-time video avatar vendors implement this. */
export interface AvatarProvider {
  readonly id: string;
  render(spec: AvatarSpec): Promise<AvatarResult>;
}

const escapeXml = (s: string) =>
  s.replace(/[<>&"']/g, (c) => ({ "<": "&lt;", ">": "&gt;", "&": "&amp;", '"': "&quot;", "'": "&apos;" })[c] as string);

export function initials(name: string): string {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return "?";
  return (parts[0][0] + (parts.length > 1 ? parts[parts.length - 1][0] : "")).toUpperCase();
}

/** Zero-cost provider: an initials monogram with a visible "AI" badge. */
export class InitialsAvatarProvider implements AvatarProvider {
  readonly id = "initials";

  async render(spec: AvatarSpec): Promise<AvatarResult> {
    const [a, b] = spec.palette ?? ["#5b3df5", "#e8613c"];
    const svg =
      '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 128 128" role="img" aria-label="' + escapeXml(spec.name) + ' (AI character)">' +
      '<defs><linearGradient id="g" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="' + escapeXml(a) + '"/><stop offset="1" stop-color="' + escapeXml(b) + '"/></linearGradient></defs>' +
      '<rect width="128" height="128" rx="64" fill="url(#g)"/>' +
      '<text x="64" y="76" text-anchor="middle" font-family="Georgia, serif" font-size="44" fill="#fff">' + escapeXml(initials(spec.name)) + "</text>" +
      '<rect x="78" y="96" width="34" height="20" rx="10" fill="#16141a"/><text x="95" y="110" text-anchor="middle" font-family="sans-serif" font-size="11" fill="#fff">AI</text>' +
      "</svg>";
    return { kind: "svg", data: svg, isAiGenerated: true };
  }
}

type Colors = { a: string; b: string; c: string };

const ART: Record<string, (k: Colors) => string> = {
  orb: ({ a, b, c }) =>
    '<circle cx="64" cy="64" r="58" fill="none" stroke="' + b + '" stroke-opacity=".35" stroke-width="2"/>' +
    '<circle cx="64" cy="64" r="44" fill="url(#fg)"/>' +
    '<circle cx="50" cy="48" r="14" fill="' + c + '" opacity=".55"/>' +
    '<circle cx="64" cy="64" r="44" fill="none" stroke="' + a + '" stroke-opacity=".25" stroke-width="3"/>',
  aurora: ({ a, b, c }) =>
    '<path d="M-4 84 C24 56 44 108 70 80 S112 56 132 76 V132 H-4Z" fill="' + a + '" opacity=".9"/>' +
    '<path d="M-4 66 C22 38 50 92 76 62 S114 40 132 58 V132 H-4Z" fill="' + b + '" opacity=".7"/>' +
    '<path d="M-4 48 C26 20 52 70 82 44 S116 26 132 40 V132 H-4Z" fill="' + c + '" opacity=".6"/>',
  prism: ({ a, b, c }) =>
    '<polygon points="64,18 108,98 20,98" fill="' + a + '"/>' +
    '<polygon points="64,18 108,98 64,98" fill="' + b + '" opacity=".85"/>' +
    '<polygon points="64,56 90,98 38,98" fill="' + c + '" opacity=".7"/>',
  bloom: ({ a, b, c }) =>
    [0, 60, 120, 180, 240, 300]
      .map((r) => '<ellipse cx="64" cy="40" rx="14" ry="26" fill="' + (r % 120 === 0 ? a : b) + '" opacity=".6" transform="rotate(' + r + ' 64 64)"/>')
      .join("") + '<circle cx="64" cy="64" r="12" fill="' + c + '"/>',
  horizon: ({ a, b, c }) =>
    '<circle cx="64" cy="52" r="22" fill="' + c + '"/>' +
    '<path d="M-4 92 Q32 62 64 86 T132 80 V132 H-4Z" fill="' + a + '"/>' +
    '<path d="M-4 108 Q40 84 80 104 T132 100 V132 H-4Z" fill="' + b + '"/>',
  mosaic: ({ a, b, c }) => {
    const cols = [a, b, c, b, a, c, c, a, b];
    return cols
      .map((fill, i) => '<rect x="' + (24 + (i % 3) * 28) + '" y="' + (24 + Math.floor(i / 3) * 28) + '" width="24" height="24" rx="6" fill="' + fill + '" opacity=".92"/>')
      .join("");
  },
  wisp: ({ a, b, c }) =>
    '<path d="M24 92 C40 40 72 40 64 70 S96 110 106 44" fill="none" stroke="' + a + '" stroke-width="7" stroke-linecap="round"/>' +
    '<path d="M30 106 C52 64 84 70 76 92 S100 118 108 70" fill="none" stroke="' + b + '" stroke-width="7" stroke-linecap="round" opacity=".85"/>' +
    '<path d="M20 70 C34 36 62 30 58 56" fill="none" stroke="' + c + '" stroke-width="5" stroke-linecap="round" opacity=".9"/>',
  silhouette: ({ a, b }) =>
    '<circle cx="64" cy="50" r="19" fill="' + a + '"/>' +
    '<path d="M24 118 C24 86 44 74 64 74 S104 86 104 118Z" fill="' + b + '"/>',
};

/**
 * Pure, deterministic, dependency-free SVG for a preset avatar.
 * Abstract and illustrated only: there are no photos, and no faces that could resemble a real person.
 * Always carries a visible "AI" badge.
 */
export function renderAvatarSvg(spec: AvatarSpec): string {
  const presetId = spec.presetId && isAvatarPreset(spec.presetId) ? spec.presetId : DEFAULT_AVATAR.presetId;
  const palette = AVATAR_PALETTES.find((p) => p.id === spec.paletteId) ?? AVATAR_PALETTES[0];
  const backdrop: Backdrop = spec.backdrop && isBackdrop(spec.backdrop) ? spec.backdrop : "soft";
  const [pa, pb, pc] = palette.colors;
  const fg: Colors = backdrop === "vivid" ? { a: "#ffffff", b: pc, c: "#ffffff" } : { a: pa, b: pb, c: pc };
  const bg =
    backdrop === "vivid"
      ? '<rect width="128" height="128" fill="url(#bg)"/>'
      : '<rect width="128" height="128" fill="' + (backdrop === "dark" ? "#16141a" : "#f3efe8") + '"/>';
  const badgeFill = backdrop === "dark" ? "#f6f3ee" : "#16141a";
  const badgeText = backdrop === "dark" ? "#16141a" : "#ffffff";
  return (
    '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 128 128">' +
    "<defs>" +
    '<linearGradient id="fg" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="' + fg.a + '"/><stop offset="1" stop-color="' + fg.b + '"/></linearGradient>' +
    '<linearGradient id="bg" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="' + pa + '"/><stop offset="1" stop-color="' + pb + '"/></linearGradient>' +
    '<clipPath id="clip"><circle cx="64" cy="64" r="64"/></clipPath>' +
    "</defs>" +
    '<g clip-path="url(#clip)">' + bg + ART[presetId](fg) + "</g>" +
    '<rect x="82" y="100" width="40" height="22" rx="11" fill="' + badgeFill + '" stroke="#f6f3ee" stroke-width="2"/>' +
    '<text x="102" y="115" text-anchor="middle" font-family="Arial, sans-serif" font-size="12" font-weight="700" fill="' + badgeText + '">AI</text>' +
    "</svg>"
  );
}

export function avatarDataUri(svg: string): string {
  return "data:image/svg+xml;utf8," + encodeURIComponent(svg);
}

/** Zero-cost provider: curated abstract/illustrated presets with color and backdrop options. */
export class PresetAvatarProvider implements AvatarProvider {
  readonly id = "preset";

  async render(spec: AvatarSpec): Promise<AvatarResult> {
    return { kind: "svg", data: renderAvatarSvg(spec), isAiGenerated: true };
  }
}
