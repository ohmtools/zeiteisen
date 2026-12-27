import { describe, expect, it } from "vitest";

import { reference } from "../../../test/reference";
import { type Line, linesOf, type Piece, startsOf, ticked } from "./read";

/** A piece as the reference says it, with places in the whole text */
function said(piece: Piece, start: number) {
  const place = {
    kind: piece.kind,
    from: start + piece.from,
    to: start + piece.to,
  };
  if (piece.kind === "text") return { ...place, shows: piece.shows };
  if (piece.kind === "web")
    return {
      ...place,
      ...(piece.showsFrom > piece.from && {
        textFrom: start + piece.showsFrom,
      }),
      shows: piece.shows,
      href: piece.address,
    };
  const { label, days, since, until, time } = piece.link;
  return {
    ...place,
    label,
    ...(days.length && { days }),
    ...(since && { since }),
    ...(until && { until }),
    ...(time && { time }),
  };
}

const saidLine = ({ task, isHeading, pieces }: Line, from: number) => ({
  from,
  ...(task && {
    task: task.isDone ? "done" : "open",
    box: from + task.box,
    ...(task.indent && { indent: task.indent }),
  }),
  ...(isHeading && { heading: true }),
  pieces: pieces.map((piece) => said(piece, from)),
});

const { cases } = reference<string, unknown>("notes-read");

const addressesIn = (text: string) =>
  linesOf(text)
    .flatMap(({ pieces }) => pieces)
    .flatMap((piece) => (piece.kind === "web" ? piece.address : []));

describe("reading", () => {
  it.each(cases)("$name", ({ given, expected }) => {
    const lines = linesOf(given);
    const starts = startsOf(lines);
    expect(lines.map((line, i) => saidLine(line, starts[i]))).toEqual(expected);
  });

  // Versions up to 2.3.0 read them so, and people have written them.
  it.each([
    [
      "(https://a.de)[Script](https://b.de/x)",
      ["https://a.de/", "https://b.de/x"],
    ],
    [
      "https://a.de/[Script](https://b.de/x)",
      ["https://a.de/", "https://b.de/x"],
    ],
    [
      "www.a.de/x,[1](https://b.de/x)",
      ["https://www.a.de/x", "https://b.de/x"],
    ],
  ])("a named link begins right behind an address: %s", (text, addresses) =>
    expect(addressesIn(text)).toEqual(addresses),
  );

  it.each([
    ["ask @[the team](https://a.de/x)", "the team"],
    ["@[see [Script](https://a.de/x)", "Script"],
  ])(
    "a named link behind an @[ that begins no link to a class: %s",
    (text, shows) =>
      expect(linesOf(text)[0].pieces).toContainEqual(
        expect.objectContaining({ kind: "web", shows }),
      ),
  );

  it("loses no character of the text", () => {
    for (const { given } of cases) {
      const lines = linesOf(given);
      expect(lines.map(({ text }) => text).join("\n")).toBe(given);
      expect(startsOf(lines).at(-1)! + lines.at(-1)!.text.length).toBe(
        given.length,
      );
    }
  });

  it("takes linear time", () => {
    const longest = (run: string, length: number) => {
      const text = run.repeat(Math.ceil(length / run.length));
      const times = Array.from({ length: 3 }, () => {
        const start = performance.now();
        linesOf(text);
        return performance.now() - start;
      });
      return Math.min(...times);
    };
    const runs = [
      "[",
      "@[",
      "(www.a.de",
      "[x](https://a.de/(",
      "https://a.de/[x](https://a.de/(",
      "www.a.de/[x",
      "@[a ",
      "[a",
      "[x](www.a()",
      "www.a.de)",
      "www.a.de ",
      "@[MA3]",
      "- [ ] ",
      " ",
    ];
    for (const run of runs) {
      const time = longest(run, 100_000);
      expect(longest(run, 1_000_000), run).toBeLessThan(40 * time + 100);
    }
  }, 60_000);

  it("keeps what it has read of lines that did not change", () => {
    const before = linesOf("a\n- [ ] b\n\nc\n");
    const after = linesOf("a\nnew\n- [ ] b\n\nc\n", before);
    expect(after[0]).toBe(before[0]);
    after.slice(2).forEach((line, i) => expect(line).toBe(before[i + 1]));
  });
});

it("ticks a box and takes the tick back", () => {
  const text = "- [ ] a\n- [X] b";
  expect(ticked(text, 3)).toBe("- [x] a\n- [X] b");
  expect(ticked(ticked(text, 3), 3)).toBe(text);
  expect(ticked(ticked(text, 11), 11)).toBe("- [ ] a\n- [x] b");
});
