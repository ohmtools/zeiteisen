import * as lucide from "@lucide/solid";
import { type JSX, render } from "@solidjs/web";
import { expect, test } from "vitest";

import * as own from "./icons";

const SIZE = 96;

/** How dark each point is */
async function drawn(icon: () => JSX.Element) {
  const host = document.createElement("div");
  const dispose = render(icon, host);
  const svg = host.querySelector("svg")!;
  svg.setAttribute("xmlns", "http://www.w3.org/2000/svg");
  const picture = new Image(SIZE, SIZE);
  picture.src = `data:image/svg+xml,${encodeURIComponent(svg.outerHTML)}`;
  await picture.decode();
  const canvas = document.createElement("canvas");
  canvas.width = canvas.height = SIZE;
  const pen = canvas.getContext("2d")!;
  pen.drawImage(picture, 0, 0, SIZE, SIZE);
  dispose();
  const { data } = pen.getImageData(0, 0, SIZE, SIZE);
  return data.filter((_, i) => i % 4 === 3);
}

test.each(Object.keys(own) as (keyof typeof own)[])(
  "%s looks as Lucide's",
  async (name) => {
    const [Own, Theirs] = [own[name], lucide[name]];
    const [one, other] = [
      await drawn(() => <Own />),
      await drawn(() => <Theirs />),
    ];
    expect(one.some((dark) => dark > 200)).toBe(true);
    const wrong = one.filter((dark, i) => Math.abs(dark - other[i]) > 64);
    expect(wrong.length).toBeLessThan(5);
  },
);
