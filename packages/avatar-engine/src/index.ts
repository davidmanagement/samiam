export interface AvatarSpec {
  name: string;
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
