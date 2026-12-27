import { flush } from "solid-js";
import { describe, expect, it } from "vitest";
import { page, userEvent } from "vitest/browser";

import { frames, onWednesday } from "~/components/testing";
import { lesson } from "~/lib/model/testing";
import { chooseLanguage } from "~/state/language";
import {
  face,
  openNotes,
  planOf,
  stored,
  withLetters,
  writeInAnotherTab,
} from "./testing";

onWednesday();

const button = (name: string | RegExp) => page.getByRole("button", { name });
const NAMES = [
  "Grundlagen der Elektrotechnik und Informationstechnik 1",
  "Grundlagen der Elektrotechnik und Informationstechnik 2",
  "Donaudampfschifffahrtselektrizitätenhauptbetriebswerkbauunterbeamtengesellschaft",
];

describe.each([
  ["narrow", [360, 740]],
  ["compact", [834, 1194]],
  ["low", [844, 390]],
  ["wide", [1440, 900]],
] as const)("%s", (_, size) => {
  describe("an answer to a link that leads nowhere keeps the focus with the notes", () => {
    const later = lesson("MA3", { column: "thursday", times: "10:00-11:30" });
    const LINK = "@[2026-10-22 08:00 MA3 SU]";

    it("linked again: at the link", async () => {
      await openNotes(`Blatt ${LINK}`, {
        size,
        profiles: [planOf("A", later)],
      });
      await button(/^MA3/).click();
      await button(/^Neu verknüpfen/).click();
      await expect.poll(stored).toBe("Blatt @[2026-10-22 10:00 MA3 SU]");
      await expect.element(button(/^MA3/)).toHaveFocus();
    });

    it("kept as text: at the notes", async () => {
      await openNotes(`Blatt ${LINK}`, {
        size,
        profiles: [planOf("A", later)],
      });
      await button(/^MA3/).click();
      await button("Als Text behalten").click();
      await expect.poll(stored).not.toContain("@");
      await expect.poll(face).toHaveFocus();
      expect(face().tagName).toBe("DIV");
    });

    it("in the other profile: at the link", async () => {
      await openNotes(`Blatt @[2026-10-22 10:00 MA3 SU]`, {
        size,
        profiles: [planOf("A"), planOf("B", later)],
      });
      await button(/^MA3/).click();
      await button(/^Zu „B“ wechseln/).click();
      await expect
        .element(page.getByTitle("Im Stundenplan zeigen"))
        .toHaveFocus();
    });
  });

  it("the picker says names in full, also above their dates", async () => {
    await openNotes("Blatt", {
      size,
      profiles: [
        planOf("A", ...NAMES.map((name) => lesson(name, { group: "2.1" }))),
      ],
    });
    const picker = page.getByRole("dialog", { name: "Termin verknüpfen" });
    const expectWhole = (name: string) => {
      const said = picker
        .getByText(`${name} SU 2.1`, { exact: true })
        .element();
      expect(said.scrollWidth, name).toBeLessThanOrEqual(said.clientWidth);
      const { left, right } = said.getBoundingClientRect();
      expect(left).toBeGreaterThanOrEqual(0);
      expect(right).toBeLessThanOrEqual(size[0]);
    };
    await button("Termin").click();
    for (const [i, name] of NAMES.entries()) {
      const row = picker.getByRole("listitem").filter({ hasText: name });
      await expect.element(row).toBeVisible();
      expectWhole(name);
      await row.getByRole("button", { name: /^Weitere Termine von/ }).click();
      await expect.element(button("Alle wählen")).toBeVisible();
      expectWhole(name);
      if (i < NAMES.length - 1) await button("Zurück").last().click();
    }
  });

  it("a long name in a link gives way to its date, and no line gets higher", async () => {
    await openNotes(
      [
        `@[2026-10-26 08:00 ${NAMES[2]} SU]`,
        `- [ ] @[2026-10-26 08:00 ${NAMES[2]} SU]`,
        "- [ ] Blatt",
        "Zeile",
      ].join("\n"),
      { size, profiles: [planOf("A", lesson(NAMES[2]))] },
    );
    await frames();
    const heights = [...face().children].map(
      (line) => line.getBoundingClientRect().height,
    );
    expect(new Set(heights.map(Math.round)).size).toBe(1);
    expect(face().scrollWidth).toBeLessThanOrEqual(face().clientWidth);
    for (const date of page.getByText("Mo 26.10.").elements()) {
      expect(date.scrollWidth).toBeLessThanOrEqual(
        date.clientWidth || Infinity,
      );
      const chip = date.closest("button")!.getBoundingClientRect();
      const { left, right } = date.getBoundingClientRect();
      expect(left).toBeGreaterThan(chip.left);
      expect(right).toBeLessThanOrEqual(chip.right);
      expect(right).toBeLessThanOrEqual(face().getBoundingClientRect().right);
    }
  });

  it("a task's box stands in the middle of its line", async () => {
    await openNotes("- [ ] Blatt", { size });
    const box = page.getByRole("checkbox").element().getBoundingClientRect();
    const line = face().children[0].getBoundingClientRect();
    expect(
      Math.abs(box.top + box.bottom - line.top - line.bottom) / 2,
    ).toBeLessThanOrEqual(1);
  });
});

it("the answer to a link that leads nowhere counts, too, if another tab wrote above it meanwhile", async () => {
  const text = "Blatt @[2026-10-22 08:00 XYZ SU]";
  await openNotes(text);
  await button(/^XYZ/).click();
  await expect.element(button("Als Text behalten")).toBeVisible();
  writeInAnotherTab(`oben\n${text}`);
  flush();
  await button("Als Text behalten").click();
  await expect.poll(stored).toBe("oben\nBlatt XYZ SU, Do 22.10. 08:00");
});

it("a link to a day of another semester is quiet, not red, and says how far this one goes", async () => {
  await openNotes("@[2025-10-23 08:00 XYZ SU] und @[2026-10-22 08:00 XYZ SU]");
  const [old, gone] = button(/^XYZ/).elements();
  const colourOf = (chip: Element) => getComputedStyle(chip).color;
  expect(colourOf(old)).not.toBe(colourOf(gone));
  await button(/^XYZ/).first().click();
  const said = page.getByRole("dialog", {
    name: "Außerhalb der Vorlesungszeit",
  });
  await expect
    .element(
      said.getByText("Die aktuelle Vorlesungszeit geht vom 1.10. bis 22.1."),
    )
    .toBeVisible();
  await said.getByRole("button", { name: "Als Text behalten" }).click();
  await expect
    .poll(stored)
    .toBe("XYZ SU, Do 23.10. 08:00 und @[2026-10-22 08:00 XYZ SU]");
});

it("the answer counts for the link that was pressed, also where another line says the same", async () => {
  const same = "Blatt @[2026-10-22 08:00 XYZ SU]";
  const lines = ["# Mo", same, "# Di", same];
  await openNotes(lines.join("\n"));
  await button(/^XYZ/).last().click();
  await expect.element(button("Als Text behalten")).toBeVisible();
  writeInAnotherTab(["oben", ...lines].join("\n"));
  flush();
  await button("Als Text behalten").click();
  const answered = "Blatt XYZ SU, Do 22.10. 08:00";
  await expect
    .poll(stored)
    .toBe(["oben", "# Mo", same, "# Di", answered].join("\n"));
});

it.each(["de", "en"] as const)(
  "on a phone turned sideways all of a refused link is in sight: %s",
  async (language) => {
    await openNotes("Blatt", { size: [844, 390] });
    chooseLanguage(language);
    flush();
    await page.getByRole("button", { name: "Link" }).click();
    const address = page.getByPlaceholder("https://");
    await address.fill("x y");
    await userEvent.keyboard("{Enter}");
    const reason = page.getByText(/^(Nur Webadressen|Only web addresses)/);
    await expect.element(reason).toBeVisible();
    const insert = button(/^(Einfügen|Insert)$/).element();
    const words = document.createRange();
    words.selectNodeContents(reason.element());
    // The popup finds its place once more.
    await expect
      .poll(() => {
        const { top, bottom, left } = insert.getBoundingClientRect();
        const field = address.element().getBoundingClientRect();
        const popup = insert.closest("[data-popup]")!.getBoundingClientRect();
        return {
          isBelowField: top > field.bottom,
          isInPopup: bottom < popup.bottom && popup.bottom < 390,
          isBesideReason: words.getBoundingClientRect().right < left,
        };
      })
      .toEqual({ isBelowField: true, isInPopup: true, isBesideReason: true });
  },
);

it.each([16, 24, 32])(
  "with letters of %i px a class stays in its frame",
  async (letters) => {
    withLetters(letters);
    await openNotes(
      "- [ ] Blatt @[2026-10-22 08:00 MA3 SU] und @[MA3 2026-10-22+]",
    );
    for (const chip of button(/^MA3/).elements()) {
      const frame = chip.getBoundingClientRect();
      const line = parseFloat(getComputedStyle(chip.parentElement!).lineHeight);
      expect(frame.height).toBeLessThan(line);
      for (const part of chip.children) {
        const box = part.getBoundingClientRect();
        expect(box.top).toBeGreaterThanOrEqual(frame.top);
        expect(box.bottom).toBeLessThanOrEqual(frame.bottom);
        expect(box.right).toBeLessThanOrEqual(frame.right);
      }
    }
  },
);
