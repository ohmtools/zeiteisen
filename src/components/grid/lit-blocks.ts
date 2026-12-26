import { createEffect } from "solid-js";

import { wantsLessMotion } from "~/lib/ohmtools/motion";
import { useApp } from "~/state/app";
import { shownBlocks } from "./shown-blocks";

/** The classes that a link of the notes has led to come into sight and pulse. */
export function showLitBlocks() {
  createEffect(useApp().lit, (isLit) => {
    const found = shownBlocks().filter(({ meetings }) => meetings.some(isLit));
    const isStill = wantsLessMotion();
    found[0]?.element.scrollIntoView({
      block: "nearest",
      behavior: isStill ? "instant" : "smooth",
    });
    if (!isStill) for (const { element } of found) pulse(element);
  });
}

const pulse = (element: HTMLElement) =>
  element.animate(
    [
      { boxShadow: "0 0 0 2px var(--foreground)" },
      { boxShadow: "0 0 0 5px transparent" },
    ],
    { duration: 800, iterations: 2, easing: "ease-out" },
  );
