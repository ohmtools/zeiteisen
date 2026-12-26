import { afterEach, beforeEach, expect, it, vi } from "vitest";

import { swiped } from "./touches";

const go = vi.fn();
let grid: HTMLElement;
let bar: HTMLElement;

beforeEach(() => {
  go.mockClear();
  grid = document.body.appendChild(document.createElement("div"));
  bar = document.body.appendChild(document.createElement("div"));
  swiped(go)(grid);
});
afterEach(() => {
  grid.remove();
  bar.remove();
});

const finger = (target: EventTarget, clientX: number) => ({
  target,
  clientX,
  clientY: 400,
});
const touch = (type: string, ...touches: object[]) =>
  grid.dispatchEvent(Object.assign(new Event(type), { touches }));

it("a finger that crosses the grid swipes it", () => {
  touch("touchstart", finger(grid, 300));
  touch("touchmove", finger(grid, 200));
  touch("touchend");
  expect(go.mock.calls).toEqual([["next"]]);
});

it("a thumb that rests on the bar is no second finger", () => {
  const thumb = finger(bar, 100);
  touch("touchstart", thumb, finger(grid, 200));
  touch("touchmove", thumb, finger(grid, 300));
  touch("touchend", thumb);
  expect(go.mock.calls).toEqual([["previous"]]);
});

it("a second finger on the grid ends the swipe", () => {
  touch("touchstart", finger(grid, 300));
  touch("touchstart", finger(grid, 300), finger(grid, 200));
  touch("touchmove", finger(grid, 200), finger(grid, 100));
  touch("touchend", finger(grid, 100));
  touch("touchend");
  expect(go).not.toHaveBeenCalled();
});

it("a finger that the browser takes for scrolling swipes nothing", () => {
  touch("touchstart", finger(grid, 300));
  touch("touchmove", finger(grid, 200));
  touch("touchcancel");
  touch("touchend");
  expect(go).not.toHaveBeenCalled();
});

const pointer = (type: string, clientX: number, pointerType = "pen") =>
  grid.dispatchEvent(
    new PointerEvent(type, { pointerType, clientX, clientY: 400, buttons: 1 }),
  );

it("a pen swipes where it makes no touches, as on Windows", () => {
  pointer("pointerdown", 300);
  pointer("pointermove", 200);
  pointer("pointerup", 200);
  expect(go.mock.calls).toEqual([["next"]]);
});

it("a pen that makes touches, too, swipes once", () => {
  pointer("pointerdown", 300);
  touch("touchstart", finger(grid, 300));
  pointer("pointermove", 200);
  touch("touchmove", finger(grid, 200));
  pointer("pointerup", 200);
  touch("touchend");
  expect(go).toHaveBeenCalledTimes(1);
});

it("a mouse swipes nothing", () => {
  pointer("pointerdown", 300, "mouse");
  pointer("pointermove", 200, "mouse");
  pointer("pointerup", 200, "mouse");
  expect(go).not.toHaveBeenCalled();
});
