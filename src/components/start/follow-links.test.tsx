import { render } from "@solidjs/testing-library";
import { afterEach, expect, it, vi } from "vitest";

import { store } from "~/components/testing";
import { createApp } from "~/state/app";
import { followLinks } from "./follow-links";

const { openLink, line } = vi.hoisted(() => {
  const { promise, resolve } = Promise.withResolvers<void>();
  return { openLink: vi.fn(), line: { isThere: promise, comes: resolve } };
});
vi.mock(import("./open-link"), async () => {
  await line.isThere;
  return { openLink };
});

const address = location.href;
afterEach(() => history.replaceState(null, "", address));

it("two links that come before what opens them are one: the last", async () => {
  store({});
  render(() => {
    followLinks(createApp());
    return null;
  });
  const opened: string[] = [];
  openLink.mockImplementation((_, goHome: () => void) => {
    opened.push(location.hash);
    goHome();
  });
  for (const hash of ["#one", "#two"]) {
    const heard = new Promise((heard) =>
      addEventListener("hashchange", heard, { once: true }),
    );
    location.hash = hash;
    await heard;
  }
  line.comes();
  await vi.waitFor(() => expect(opened).toEqual(["#two"]));
  await new Promise((later) => setTimeout(later, 50));
  expect(opened).toEqual(["#two"]);
});
