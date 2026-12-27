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
