import { render } from "@solidjs/testing-library";
import { createSignal } from "solid-js";
import { beforeEach, expect, it } from "vitest";
import { page, userEvent } from "vitest/browser";

import "~/components/late-parts.testing";
import { PopupDialog } from "~/components/ohmtools/popup-dialog";
import { Button } from "~/components/ui/button";
import { Field, FieldLabel } from "~/components/ui/field";
import { WORDS } from "~/lib/ohmtools/words";
import { WordsContext } from "~/lib/ohmtools/words-context";
import { SuggestInput } from "./suggest-input";

const ROOMS = [
  { value: "KA.101" },
  { value: "KA.102" },
  { value: "WE.1", hint: "Wassertorstraße" },
];

const field = page.getByRole("combobox", { name: "Raum" });
const options = page.getByRole("option");
const save = page.getByRole("button", { name: "Speichern" });
const dialog = page.getByRole("dialog");

beforeEach(() => page.viewport(1000, 800));

function open() {
  const [value, setValue] = createSignal("");
  const [rooms, setRooms] = createSignal(ROOMS);
  const [isOpen, setOpen] = createSignal(true);
  const saved: string[] = [];
  render(() => (
    <WordsContext value={() => WORDS.de}>
      <PopupDialog
        open={isOpen()}
        title="Termin"
        onCancel={() => setOpen(false)}
        footer={
          <Button type="submit" form="form">
            Speichern
          </Button>
        }
      >
        <form
          id="form"
          onSubmit={(event) => {
            event.preventDefault();
            saved.push(value());
          }}
        >
          <Field>
            <FieldLabel>Raum</FieldLabel>
            <SuggestInput
              value={value()}
              onValueChange={setValue}
              suggestions={rooms()}
            />
          </Field>
        </form>
      </PopupDialog>
    </WordsContext>
  ));
  return { value, saved, setRooms };
}

it("opens on a press and on typing, not with the focus", async () => {
  open();
  await expect.element(field).toHaveFocus();
  await expect.element(options).not.toBeInTheDocument();
  await field.click();
  await expect.element(options).toHaveLength(3);
  await userEvent.keyboard("we");
  await expect.element(options).toHaveTextContent("WE.1Wassertorstraße");
});

it("finds by the hint, and stays closed without a match", async () => {
  const { value } = open();
  await field.fill("wasser");
  await options.click();
  expect(value()).toBe("WE.1");
  await expect.element(options).not.toBeInTheDocument();
  await field.fill("Q");
  await expect.element(field).toHaveAttribute("aria-expanded", "false");
  await expect.element(page.getByRole("listbox")).not.toBeInTheDocument();
});

it("hides nothing beside it", async () => {
  open();
  await field.fill("KA");
  await expect.element(options).toHaveLength(2);
  await expect.element(save).toBeVisible();
});

it("is as wide as the field, right below it", async () => {
  open();
  await field.click();
  await expect.element(options).toHaveLength(3);
  const list = page.getByRole("listbox").element().parentElement!;
  await expect
    .poll(() => {
      const [box, below] = [field.element(), list].map((one) =>
        one.getBoundingClientRect(),
      );
      return [
        Math.round(below.width - box.width),
        Math.round(below.top - box.bottom),
        Math.round(below.left - box.left),
      ];
    })
    .toEqual([0, 6, 0]);
});

it("Enter takes the marked one, and saves only without one", async () => {
  const { value, saved } = open();
  await field.fill("KA");
  await userEvent.keyboard("{ArrowDown}{ArrowDown}{Enter}");
  expect(value()).toBe("KA.102");
  expect(saved).toEqual([]);
  await expect.element(options).not.toBeInTheDocument();
  await field.fill("KA");
  await expect.element(options).toHaveLength(2);
  await userEvent.keyboard("{Enter}");
  expect(saved).toEqual(["KA"]);
});

it("Esc closes the list and keeps the text, then what is around it", async () => {
  const { value } = open();
  await field.fill("KA");
  await expect.element(options).toHaveLength(2);
  await userEvent.keyboard("{Escape}");
  await expect.element(options).not.toBeInTheDocument();
  expect(value()).toBe("KA");
  await expect.element(field).toHaveFocus();
  await userEvent.keyboard("{Escape}");
  await expect.element(dialog).not.toBeInTheDocument();
});

it("left without a match it stays closed when one comes", async () => {
  const { setRooms } = open();
  await field.fill("Q");
  await userEvent.keyboard("{Tab}");
  await expect.element(field).not.toHaveFocus();
  setRooms([{ value: "Q1" }]);
  await expect.element(options).not.toBeInTheDocument();
  await field.click();
  await expect.element(options).toHaveTextContent("Q1");
});
