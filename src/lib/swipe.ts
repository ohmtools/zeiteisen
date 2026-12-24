import type { Day } from "@/lib/primitives/subject";
import { DAYS } from "@/lib/primitives/week";

export function dayByKey(day: Day, key: string): Day | null {
  const index = DAYS.indexOf(day);
  switch (key) {
    case "ArrowLeft":
      return DAYS[(index - 1 + DAYS.length) % DAYS.length];
    case "ArrowRight":
      return DAYS[(index + 1) % DAYS.length];
    case "Home":
      return DAYS[0];
    case "End":
      return DAYS[DAYS.length - 1];
    default:
      return null;
  }
}

const SWIPE_MIN_PX = 50;

const SLOP_PX = 10;

export function swipeDirection(dx: number, dy: number): -1 | 0 | 1 {
  if (Math.abs(dx) < SWIPE_MIN_PX || Math.abs(dx) < Math.abs(dy) * 1.5) return 0;
  return dx < 0 ? 1 : -1;
}

// A touch whose first move went up or down is a scroll, however it ends.
export function firstAxis(dx: number, dy: number): "x" | "y" | null {
  if (Math.abs(dx) <= SLOP_PX && Math.abs(dy) <= SLOP_PX) return null;
  return Math.abs(dy) > Math.abs(dx) ? "y" : "x";
}

// Past "Other" to the next week's Monday, before Monday to the last week's "Other"
// (user request).
export function swipeStep(
  day: Day,
  direction: -1 | 1,
  weeks: boolean,
): { day: Day; week: -1 | 0 | 1 } | null {
  const next = DAYS[DAYS.indexOf(day) + direction];
  if (next) return { day: next, week: 0 };
  if (!weeks) return null;
  return { day: direction === 1 ? DAYS[0] : DAYS[DAYS.length - 1], week: direction };
}
