import { expect, it } from "vitest";
import { page } from "vitest/browser";

import { onWednesday } from "~/components/testing";
import { face, openNotes, writeAt } from "./testing";

onWednesday();

it("words marked over two lines stay apart in the field for a link's text", async () => {
  const notes = await openNotes("Blatt\nLösung");
  writeAt(notes, 0, "Blatt\nLösung".length);
  await page.getByRole("button", { name: "Link", exact: true }).click();
  const words = page.getByRole("textbox", { name: "Text", exact: true });
  await expect.element(words).toHaveValue("Blatt Lösung");
});

it("words marked while the notes are read are those of the link, too", async () => {
  await openNotes("Blatt mit Lösung\nmehr");
  const text = face().querySelector("[data-piece]")!.firstChild!;
  getSelection()!.setBaseAndExtent(text, 10, text, 16);
  await page.getByRole("button", { name: "Link", exact: true }).click();
  const words = page.getByRole("textbox", { name: "Text", exact: true });
  await expect.element(words).toHaveValue("Lösung");
});

it("a link takes the place of words marked while the notes are read, over lines and links, too", async () => {
  const notes = await openNotes(
    "# Eins\n- [ ] ab [cd](https://a.de/) ef\nletzte",
  );
  const [, first, second] = face().children;
  const pieces = first.querySelectorAll("[data-piece]");
  // From the middle of "cd" to that of "letzte"
  getSelection()!.setBaseAndExtent(
    pieces[1].firstChild!,
    1,
    second.querySelector("[data-piece]")!.firstChild!,
    3,
  );
  await page.getByRole("button", { name: "Link", exact: true }).click();
  await page.getByRole("textbox", { name: "Text", exact: true }).fill("Neu");
  await page
    .getByRole("textbox", { name: "Adresse", exact: true })
    .fill("b.de");
  await page.getByRole("button", { name: "Einfügen", exact: true }).click();
  await expect
    .poll(() => notes.text())
    .toBe("# Eins\n- [ ] ab [Neu](https://b.de/) zte");
});

it.each([
  [
    "a heading below",
    "Blatt lesen\n# Klausur",
    0,
    1,
    "[Blatt lesen](https://b.de/)\n# Klausur",
  ],
  [
    "a link below",
    "Blatt lesen\nhttps://a.de/ mehr",
    0,
    1,
    "[Blatt lesen](https://b.de/)\nhttps://a.de/ mehr",
  ],
])(
  "what is marked while the notes are read ends before %s, of which nothing is marked",
  async (_, before, from, to, after) => {
    const notes = await openNotes(before);
    const textOf = (line: number) =>
      face().children[line].querySelector("[data-piece]")!.firstChild!;
    // As WebKit and Firefox mark a line down to the beginning of the next one
    getSelection()!.setBaseAndExtent(textOf(from), 0, textOf(to), 0);
    await page.getByRole("button", { name: "Link", exact: true }).click();
    await page
      .getByRole("textbox", { name: "Adresse", exact: true })
      .fill("b.de");
    await page.getByRole("button", { name: "Einfügen", exact: true }).click();
    await expect.poll(() => notes.text()).toBe(after);
  },
);

it("words marked while the notes are read count also where the mouse went out above the notes", async () => {
  const notes = await openNotes("Blatt lesen\nmehr");
  const hint = page.getByText("Nur auf diesem Gerät", { exact: false });
  const words = face().querySelector("[data-piece]")!.firstChild!;
  // Only the end of the hint: nothing but the words is seen as marked.
  const above = hint.element().firstChild!;
  getSelection()!.setBaseAndExtent(
    words,
    "Blatt".length,
    above,
    above.textContent!.length,
  );
  await page.getByRole("button", { name: "Link", exact: true }).click();
  await page
    .getByRole("textbox", { name: "Adresse", exact: true })
    .fill("b.de");
  await page.getByRole("button", { name: "Einfügen", exact: true }).click();
  await expect
    .poll(() => notes.text())
    .toBe("[Blatt](https://b.de/) lesen\nmehr");
});
