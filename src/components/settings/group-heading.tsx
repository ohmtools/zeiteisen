import { Dynamic, type JSX } from "@solidjs/web";

import { createStep } from "~/lib/ohmtools/steps";

/** One level below the name of the section, which on pages is the title itself */
export function GroupHeading(props: { children: JSX.Element }) {
  const step = createStep();
  return (
    <Dynamic
      component={step() === "wide" ? "h4" : "h3"}
      class="text-sm font-semibold"
      children={props.children}
    />
  );
}
