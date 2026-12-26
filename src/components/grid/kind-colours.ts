import type { Kind } from "~/lib/model/lesson";

/** Ground and border. Of several kinds `colourOf` says which counts. */
export const KIND_COLOURS: Record<Kind, string> = {
  SU: "bg-kind-su border-kind-su-border",
  Pr: "bg-kind-pr border-kind-pr-border",
  Ue: "bg-kind-ue border-kind-ue-border",
  Tu: "bg-kind-tu border-kind-tu-border",
  S: "bg-kind-s border-kind-s-border",
  WF: "bg-kind-wf border-kind-wf-border",
};
