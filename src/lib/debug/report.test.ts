import { expect, it, onTestFinished, vi } from "vitest";

import { reportOf, sizeText, spanText } from "./report";

it("says sizes in the unit that fits", () => {
  expect([512, 1536, 2 * 1024 ** 2, 33 * 1024 ** 3].map(sizeText)).toEqual([
    "512 B",
    "1.5 KB",
    "2.0 MB",
    "33.0 GB",
  ]);
});

it("says spans by their two largest units", () => {
  const minute = 60_000;
  const hour = 60 * minute;
  expect([59_999, minute, 47 * hour, 48 * hour, -5].map(spanText)).toEqual([
    "59s",
    "1m 0s",
    "47h 0m",
    "2d 0h",
    "0s",
  ]);
});

it("a part that fails says so, and the others are there", async () => {
  const report = await reportOf([
    { title: "App", lines: () => ["version: 1.0.0"] },
    {
      title: "Storage",
      lines: () => {
        throw new Error("no access");
      },
    },
    {
      title: "Service worker",
      lines: () => Promise.reject(new Error("gone")),
    },
    { title: "Data", lines: () => Promise.resolve(["profiles: 1"]) },
  ]);
  expect(report).toBe(`Zeiteisen debug info

## App
  version: 1.0.0

## Storage
  failed: no access

## Service worker
  failed: gone

## Data
  profiles: 1
`);
});

it("a part that never answers does not keep the others back", async () => {
  vi.useFakeTimers();
  onTestFinished(() => void vi.useRealTimers());
  const said = vi.fn();
  void reportOf([
    { title: "App", lines: () => ["version: 1.0.0"] },
    // As a browser whose store for files hangs
    { title: "Service worker", lines: () => new Promise(() => {}) },
  ]).then(said);
  await vi.advanceTimersByTimeAsync(20_000);
  expect(said).toHaveBeenCalledWith(expect.stringContaining("version: 1.0.0"));
});
