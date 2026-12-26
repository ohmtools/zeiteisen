import { type Direction, type Point, swipeFrom } from "~/lib/swipes";

const pointOf = ({ clientX, clientY }: Touch): Point => [clientX, clientY];

/**
 * For the `ref` of what is swiped. Touches, not pointers: iOS cancels a pointer as soon as it might scroll.
 * A second finger ends the swipe, one that rests beside the element is none.
 */
export const swiped =
  (go: (direction: Direction) => void) => (element: HTMLElement) => {
    let swipe: ReturnType<typeof swipeFrom> | undefined;
    const fingersOn = ({ touches }: TouchEvent) =>
      [...touches].filter(({ target }) => element.contains(target as Node));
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
    listen("touchend", () => {
      const direction = swipe?.end();
      swipe = undefined;
      if (direction) go(direction);
    });
    listen("touchcancel", () => (swipe = undefined));
  };
