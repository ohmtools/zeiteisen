import { untrack } from "solid-js";

import type { Meeting } from "~/lib/grid/grid";
import type { Block } from "~/lib/grid/lanes";

type Shown = Block<Meeting>;

const BLOCK = "[data-block]";
const blocks = new WeakMap<Element, () => Shown>();
const shownBy = (element: Element) => untrack(() => blocks.get(element)?.());

/** For the `ref` of a block */
export const showsBlock = (block: () => Shown) => (element: HTMLElement) =>
  void blocks.set(element, block);

/** The block that an event hit */
export function blockAt(target: EventTarget | null) {
  const element = target instanceof Element && target.closest(BLOCK);
  return element ? shownBy(element) : undefined;
}

/** What is on the screen just now, in the document's order */
export const shownBlocks = () =>
  [...document.querySelectorAll<HTMLElement>(BLOCK)].map((element) => ({
    element,
    meetings: shownBy(element)?.meetings ?? [],
  }));

/** The first block that holds such a class */
export const elementOf = (some: (meeting: Meeting) => boolean) =>
  shownBlocks().find(({ meetings }) => meetings.some(some))?.element;
