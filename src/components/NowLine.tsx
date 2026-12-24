import { useNow } from "@/hooks/useNow";
import { shareOfHours } from "@/lib/blocks";

export function NowLine() {
  const share = shareOfHours(useNow());
  if (share === null) return null;

  return (
    <div
      aria-hidden
      className="pointer-events-none absolute inset-x-0 z-10 h-0.5 -translate-y-1/2 bg-destructive transition-[top] duration-1000 ease-linear"
      style={{ top: `${share * 100}%` }}
    >
      <div className="absolute top-1/2 -left-1 size-2 -translate-y-1/2">
        <span className="absolute inset-0 animate-ping rounded-full bg-destructive/60 [animation-duration:2.4s]" />
        <span className="absolute inset-0 rounded-full bg-destructive" />
      </div>
    </div>
  );
}
