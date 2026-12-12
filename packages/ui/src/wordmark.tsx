export function Wordmark({ className = "" }: { className?: string }) {
  return (
    <span className={"font-display text-2xl tracking-tight " + className}>
      Sam<span className="italic text-accent">I</span>Am
    </span>
  );
}
