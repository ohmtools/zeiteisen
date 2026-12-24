import type { Kind } from "@/lib/primitives/subject";
import { colourKind } from "@/lib/layout";

// Whole class names: Tailwind finds them by scanning the source text.
export const KIND_CLASS: Record<Kind, string> = {
  SU: "bg-kind-su border-kind-su-border",
  Ue: "bg-kind-ue border-kind-ue-border",
  Pr: "bg-kind-pr border-kind-pr-border",
  Tu: "bg-kind-tu border-kind-tu-border",
  S: "bg-kind-s border-kind-s-border",
  WF: "bg-kind-wf border-kind-wf-border",
};

// By kind alone, never by timetable (user decision).
export function kindClass(kinds: readonly Kind[]): string {
  return KIND_CLASS[colourKind(kinds)];
}
