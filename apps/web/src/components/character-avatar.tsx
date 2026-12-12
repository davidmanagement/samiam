import { avatarDataUri, renderAvatarSvg } from "@samiam/avatar-engine";
import type { CharacterAppearance } from "@samiam/shared";

/** Renders a preset avatar as an <img> data URI, so the SVG can never inject markup into the page. */
export function CharacterAvatar({
  name,
  appearance,
  size = 64,
  decorative = false,
  className = "",
}: {
  name: string;
  appearance: CharacterAppearance;
  size?: number;
  decorative?: boolean;
  className?: string;
}) {
  const src = avatarDataUri(renderAvatarSvg({ name, ...appearance }));
  return (
    // eslint-disable-next-line @next/next/no-img-element
    <img
      src={src}
      alt={decorative ? "" : name + " (AI character avatar)"}
      width={size}
      height={size}
      className={"shrink-0 select-none " + className}
      draggable={false}
    />
  );
}
