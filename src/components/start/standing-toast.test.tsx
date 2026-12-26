import { render, screen } from "@solidjs/testing-library";
import { flush } from "solid-js";
import { afterEach, expect, test, vi } from "vitest";

import { AppShell } from "~/components/ohmtools/app-shell";
import { everythingLate } from "~/lib/ohmtools/late";
import { toast } from "~/lib/ohmtools/toasts";
import startLate from "~/lib/texts/start-late.json";
import { chooseLanguage, language, textsOf } from "~/state/language";
import { createStandingToast } from "./standing-toast";

const text = textsOf(startLate);
const GERMAN = startLate.updateReady.de;
const ENGLISH = startLate.updateReady.en;

afterEach(() => {
  toast.dismiss();
  flush();
  localStorage.clear();
});

const speak = (language: "de" | "en") => {
  chooseLanguage(language);
  flush();
};

const says = (text: string) => () => screen.queryByText(text) !== null;

async function renderToast() {
  speak("de");
  let raise!: (onAction: () => void) => void;
  render(() => {
    raise = createStandingToast("standing", (onAction: () => void) => ({
      title: text("updateReady"),
      action: { label: "Los", onAction },
    }));
    return (
      <AppShell locale={language()} title="Zeiteisen" brand="Zeiteisen">
        <p>Raster</p>
      </AppShell>
    );
  });
  await everythingLate();
  flush();
  return raise;
}

test("a toast that stays follows the language, once, and still does its work", async () => {
  const work = vi.fn();
  (await renderToast())(work);
  await expect.poll(says(GERMAN)).toBe(true);
  speak("en");
  await expect.poll(says(ENGLISH)).toBe(true);
  expect(says(GERMAN)()).toBe(false);
  expect(toast.toasts()).toHaveLength(1);
  screen.getByRole("button", { name: "Los" }).click();
  await expect.poll(() => toast.toasts()).toHaveLength(0);
  expect(work).toHaveBeenCalledOnce();
  speak("de");
  expect(toast.toasts()).toHaveLength(0);
});

test("wiped away it does not come back with another language, only when it is raised again", async () => {
  const raise = await renderToast();
  raise(() => {});
  await expect.poll(says(GERMAN)).toBe(true);
  toast.dismiss("standing");
  flush();
  speak("en");
  expect(toast.toasts()).toHaveLength(0);
  raise(() => {});
  await expect.poll(says(ENGLISH)).toBe(true);
});
