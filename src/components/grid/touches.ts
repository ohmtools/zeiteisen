import { makeEventListener } from "@solid-primitives/event-listener";

import { type Direction, type Point, swipeFrom } from "~/lib/swipes";

const viewport = window.visualViewport!;
const isZoomed = () => viewport.scale > 1.1;
const pointOf = ({ clientX, clientY }: Touch): Point => [clientX, clientY];

/**
 * For the `ref` of what is swiped. Touches, not pointers: iOS cancels a pointer as soon as it might scroll.
 * A second finger ends the swipe, one that rests beside the element is none. A pen makes no touches on
 * Windows; where it does, its pointer ends first, and once. On a zoomed page a finger moves the picture.
 */
export function swiped(go: (direction: Direction) => void) {
  let swipedOn: HTMLElement | undefined;
  makeEventListener(viewport, "resize", () => {
    if (swipedOn) swipedOn.style.touchAction = isZoomed() ? "manipulation" : "";
  });
  return (element: HTMLElement) => {
    swipedOn = element;
    let swipe: ReturnType<typeof swipeFrom> | undefined;
    const fingersOn = ({ touches }: TouchEvent) =>
      [...touches].filter(({ target }) => element.contains(target as Node));
    const end = () => {
      const direction = swipe?.end();
      swipe = undefined;
      if (direction && !isZoomed()) go(direction);
    };
    const listen = (type: string, listener: (event: TouchEvent) => void) =>
      element.addEventListener(type, listener as EventListener, {
        passive: true,
      });
    listen("touchstart", (event) => {
      const [finger, second] = fingersOn(event);
      swipe = finger && !second ? swipeFrom(pointOf(finger)) : undefined;
    });
    listen("touchmove", (event) => {
      const [finger] = fingersOn(event);
      if (finger) swipe?.moveTo(pointOf(finger));
    });
    listen("touchend", end);
    listen("touchcancel", () => (swipe = undefined));
    const listenToPen = (type: string, listener: (at: Point) => void) =>
      element.addEventListener(type, (event) => {
        const { pointerType, clientX, clientY } = event as PointerEvent;
        if (pointerType === "pen") listener([clientX, clientY]);
      });
    listenToPen("pointerdown", (at) => (swipe = swipeFrom(at)));
    listenToPen("pointermove", (at) => swipe?.moveTo(at));
    listenToPen("pointerup", end);
  };
}
