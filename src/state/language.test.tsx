import { flush } from "solid-js";
import { afterEach, expect, it, vi } from "vitest";

import { chooseLanguage, language } from "./language";

afterEach(() => vi.restoreAllMocks());

const prefer = (...languages: string[]) => {
  vi.spyOn(navigator, "languages", "get").mockReturnValue(languages);
  dispatchEvent(new Event("languagechange"));
  flush();
};

it("follows the browser's languages while the app is open, until one is chosen", () => {
  prefer("de-AT", "en");
  expect(language()).toBe("de");
  // Before the browser says so, no part of the app may speak it already.
  vi.spyOn(navigator, "languages", "get").mockReturnValue(["en-GB"]);
  expect(language()).toBe("de");
  prefer("en-GB");
  expect(language()).toBe("en");
  chooseLanguage("en");
  prefer("de");
  expect(language()).toBe("en");
});
