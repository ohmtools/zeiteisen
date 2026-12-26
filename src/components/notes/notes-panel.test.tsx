import { flush } from "solid-js";
import { describe, expect, it, vi } from "vitest";
import { page, userEvent } from "vitest/browser";

import { captureArtifact } from "../../../test/capture";
import { frames, onWednesday } from "~/components/testing";
import { face as text, openNotes, stored, writeInAnotherTab } from "./testing";

/** Every tenth line is a heading, a task or has a link to a class. */
const lines = (count: number) =>
  Array.from({ length: count }, (_, i) => {
    if (i % 10 === 0) return `# Woche ${i}`;
    if (i % 10 === 3) return `- [ ] Blatt ${i}`;
    if (i % 10 === 6) return `Zeile ${i} @[2026-10-22 08:00 MA3 SU] bis dann`;
    return `Zeile ${i}`;
  });

onWednesday();

async function open(...notes: string[]) {
  await openNotes(notes.join("\n"));
  await expect.poll(() => text().children.length).toBe(notes.length);
}

/** What ran, and the lines that were touched */
async function changedBy(act: () => void) {
  const view = text();
  const changed = new Set<number>();
  const watch = new MutationObserver((all) => {
    for (const { target, addedNodes } of all)
      for (const node of target === view ? addedNodes : [target])
        changed.add(
          [...view.children].findIndex((line) => line.contains(node)),
        );
  });
  watch.observe(view, {
    subtree: true,
    childList: true,
    attributes: true,
    characterData: true,
  });
  const { artifact } = await captureArtifact(act);
  await frames();
  watch.disconnect();
  return { artifact, changed: [...changed] };
}

describe("only the line that changes is drawn anew", () => {
  it("as another tab writes in it", async () => {
    const notes = lines(500);
    await open(...notes);
    const { artifact, changed } = await changedBy(() => {
      writeInAnotherTab(
        notes.with(106, "Neu @[2026-10-22 08:00 MA3 SU]").join("\n"),
      );
      flush();
    });
    expect(changed).toEqual([106]);
    expect(artifact).toHaveNoDiagnostics();
    expect(artifact).toStayWithinRerunBudget(40);
  });

  it("as a task is ticked", async () => {
    const notes = lines(500);
    await open(...notes);
    const box = page.getByRole("checkbox", {
      name: "Aufgabe: Blatt 13",
      exact: true,
    });
    const { artifact, changed } = await changedBy(() => {
      (box.element() as HTMLElement).click();
      flush();
    });
    expect(stored()).toBe(notes.with(13, "- [x] Blatt 13").join("\n"));
    expect(changed).toEqual([13]);
    expect(artifact).toHaveNoDiagnostics();
    expect(artifact).toStayWithinRerunBudget(40);
  });
});

it("a letter in long notes runs next to nothing", async () => {
  await open(...lines(1000));
  await userEvent.keyboard("n");
  await expect.element(page.getByRole("textbox")).toHaveFocus();
  const { artifact } = await captureArtifact(() => {
    document.execCommand("insertText", false, "x");
    flush();
  });
  expect(stored().endsWith("Zeile 999x")).toBe(true);
  expect(artifact).toHaveNoDiagnostics();
  expect(artifact).toStayWithinRerunBudget(20);
});

it("a link is struck through once its day is over", async () => {
  await open("@[2026-10-22 08:00 MA3 SU]");
  const date = page.getByText("Do 22.10.");
  const line = () => getComputedStyle(date.element()).textDecorationLine;
  expect(line()).toBe("none");
  vi.setSystemTime(new Date(2026, 9, 23, 0, 0, 5));
  document.dispatchEvent(new Event("visibilitychange"));
  flush();
  expect(line()).toBe("line-through");
});

it("an indented task stands further in", async () => {
  await open("- [ ] Blatt", "  - [ ] Aufgabe 1");
  const [outer, inner] = page
    .getByRole("checkbox")
    .elements()
    .map((box) => box.getBoundingClientRect().left);
  expect(inner).toBeGreaterThan(outer + 4);
});
