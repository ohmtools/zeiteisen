import { makeEventListener } from "@solid-primitives/event-listener";
import { createEffect, createMemo } from "solid-js";

import { createStep, currentStep } from "~/lib/ohmtools/steps";

const isPage = () => currentStep() === "narrow";

/** Another part scrolls on a phone's page than in the dialog: what was in sight in `form` is so again once it is turned. */
export function keepPlace(form: () => HTMLElement | undefined) {
  const step = createStep();
  let was = isPage();
  let place: Element | undefined;

  const middleOf = (one: Element) => {
    const { left, top, width, height } = one.getBoundingClientRect();
    return { x: left + width / 2, y: top + height / 2 };
  };
  const isInSight = (one: Element) => {
    const { x, y } = middleOf(one);
    return document.elementFromPoint(x, y)?.contains(one) ?? false;
  };
  const awayFromMiddle = (one: Element) =>
    Math.abs(middleOf(one).y - innerHeight / 2);
  const look = () => {
    // The browser has turned it, and what scrolls now begins at the top.
    const inside = isPage() === was && form();
    if (!inside) return;
    const controls = [...inside.querySelectorAll("input, button")];
    const focused = controls.find((one) => one === document.activeElement);
    place =
      focused && isInSight(focused)
        ? focused
        : controls.reduce((nearest, one) =>
            awayFromMiddle(one) < awayFromMiddle(nearest) ? one : nearest,
          );
  };
  for (const event of ["scroll", "focusin"] as const)
    makeEventListener(document, event, look, true);

  createEffect(
    createMemo(() => step() === "narrow"),
    (now) => {
      if (now === was) return;
      was = now;
      place?.scrollIntoView({ block: "center" });
    },
  );
}
