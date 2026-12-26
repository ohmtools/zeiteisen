import { type Accessor, createEffect, createMemo } from "solid-js";

import { type Column, COLUMNS } from "~/lib/model/lesson";
import {
  DURATION_OUT,
  EASE,
  slideIn,
  wantsLessMotion,
} from "~/lib/ohmtools/motion";
import { useApp } from "~/state/app";
import type { GridState } from "./grid-context";
import { shownBlocks } from "./shown-blocks";

/** From one column to the next, in ms */
const LATER = 24;

/**
 * Another week, day or view comes in from its side, a class that is new there fades in, and the ones that a
 * link of the notes has led to pulse. The first picture stands still.
 */
export function createMotion(
  frame: Accessor<HTMLElement | undefined>,
  { isOneDay, columns }: GridState,
) {
  const { plan, lit } = useApp();
  const page = createMemo(() => ({
    isOneDay: isOneDay(),
    // "Allgemein" comes after every week.
    week: plan.view() === "week" ? plan.week() : "~",
    day: isOneDay() ? COLUMNS.indexOf(plan.column()) : 0,
    classes: new Set(
      columns().flatMap((column) =>
        plan.grid().columns[column].map(({ id }) => id),
      ),
    ),
  }));

  createEffect(
    () => ({ now: page(), frame: frame(), columns: columns() }),
    ({ now, frame, columns }, last) => {
      const before = last?.now;
      if (!frame || !before || before.isOneDay !== now.isOneDay) return;
      const side = beside(now.week, before.week) || beside(now.day, before.day);
      if (!side) return fadeIn(before.classes);
      for (const one of frame.querySelectorAll<HTMLElement>("[data-slides]")) {
        const place = columns.indexOf(one.dataset.slides as Column);
        slideIn(one, side, { delay: Math.max(0, place) * LATER });
      }
    },
  );

  createEffect(lit, (isLit) => {
    const found = shownBlocks().filter(({ meetings }) => meetings.some(isLit));
    const isStill = wantsLessMotion();
    found[0]?.element.scrollIntoView({
      block: "nearest",
      behavior: isStill ? "instant" : "smooth",
    });
    if (!isStill) for (const { element } of found) pulse(element);
  });
}

const beside = <T extends string | number>(now: T, before: T) =>
  now === before ? 0 : now > before ? 1 : -1;

function fadeIn(known: ReadonlySet<string>) {
  if (wantsLessMotion()) return;
  for (const { element, meetings } of shownBlocks())
    if (!meetings.some(({ id }) => known.has(id)))
      element.animate([{ opacity: 0, scale: 0.95 }, {}], {
        duration: DURATION_OUT,
        easing: EASE,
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
