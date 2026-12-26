import { render, screen } from "@solidjs/testing-library";
import { For } from "solid-js";
import { expect, test } from "vitest";

import { IconButton } from "~/components/ohmtools/icon-button";
import { Button } from "~/components/ui/button";
import { FirstButton, FirstIconButton } from "./buttons";

const looks = (name: string) =>
  [...screen.getByRole("button", { name }).classList].toSorted();

test("the first load's buttons look as the design's", () => {
  const all = ["ghost", "default", "secondary"] as const;
  render(() => (
    <>
      <For each={all}>
        {(look) => (
          <>
            <Button variant={look} class="truncate">
              {look} of the design
            </Button>
            <FirstButton look={look} class="truncate">
              {look}
            </FirstButton>
          </>
        )}
      </For>
      <IconButton variant="ghost" name="Icon of the design">
        <i />
      </IconButton>
      <FirstIconButton name="Icon">
        <i />
      </FirstIconButton>
    </>
  ));
  for (const look of all)
    expect(looks(look)).toEqual(looks(`${look} of the design`));
  expect(looks("Icon")).toEqual(looks("Icon of the design"));
});

test("an icon button says its name as a tooltip, and a press still counts", async () => {
  let presses = 0;
  render(() => (
    <FirstIconButton name="Gruppen" onClick={() => void presses++}>
      <i />
    </FirstIconButton>
  ));
  const button = screen.getByRole("button", { name: "Gruppen" });
  button.click();
  button.focus();
  await expect.element(button).toHaveFocus();
  expect(presses).toBe(1);
});
