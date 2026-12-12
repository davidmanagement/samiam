export function AiBadge({ className = "" }: { className?: string }) {
  return (
    <span
      className={
        "inline-flex items-center gap-1 rounded-full bg-ink px-2.5 py-0.5 text-[11px] font-medium uppercase tracking-wider text-paper " +
        className
      }
    >
      <span aria-hidden className="h-1.5 w-1.5 rounded-full bg-ember" />
      AI character
    </span>
  );
}
