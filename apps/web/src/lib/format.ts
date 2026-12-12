/** Short, stable relative label for list rows (rendered on the server in UTC). */
export function formatWhen(iso: string | null, now = new Date()): string {
  if (!iso) return "No messages yet";
  const t = new Date(iso);
  const diff = now.getTime() - t.getTime();
  if (diff < 60_000) return "Just now";
  if (diff < 3_600_000) return Math.floor(diff / 60_000) + " min ago";
  if (diff < 86_400_000) return Math.floor(diff / 3_600_000) + " h ago";
  return t.toLocaleDateString("en-US", { month: "short", day: "numeric", year: t.getFullYear() === now.getFullYear() ? undefined : "numeric", timeZone: "UTC" });
}
