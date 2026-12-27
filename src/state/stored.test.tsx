import { createRoot, flush } from "solid-js";
import {
  afterEach,
  beforeEach,
  expect,
  onTestFinished,
  test,
  vi,
} from "vitest";

import type { Catalog } from "~/lib/model/catalog";
import { CATALOG, type Form } from "~/lib/storage";

import {
  changeTogether,
  createStored,
  hasUnstored,
  heldText,
  isRefusing,
} from "./stored";
import { hearStorage } from "./storage.testing";

const list = (key: string): Form<string[]> => ({
  key,
  read: (text) => (text ? text.split(",") : []),
  write: (items) => items.join(","),
});

/** The keys that the browser refuses to write */
let full: string[] = [];
const { setItem } = Storage.prototype;

beforeEach(() => {
  localStorage.clear();
  vi.spyOn(Storage.prototype, "setItem").mockImplementation(function (
    this: Storage,
    key: string,
    text: string,
  ) {
    if (full.includes(key)) throw new DOMException("", "QuotaExceededError");
    setItem.call(this, key, text);
  });
});
afterEach(() => {
  full = [];
  stored("last").change((items) => [...items, "x"]);
  flush();
  expect(hasUnstored()).toBe(false);
});

const stored = (
  key: string,
  adopt?: (before: string[], found: string[]) => string[],
) => createRoot(() => createStored(list(key), adopt));

/** What another tab does: writes and this one hears of it. */
function elsewhere(key: string, text: string | null) {
  if (text === null) localStorage.removeItem(key);
  else setItem.call(localStorage, key, text);
  hearStorage(key);
  flush();
}

const add = (item: string) => (items: string[]) => [...items, item];

test("the latest is what is stored, also before this tab hears of it", () => {
  const { value, latest } = stored("a");
  setItem.call(localStorage, "a", "1");
  expect(latest()).toEqual(["1"]);
  flush();
  expect(value()).toEqual(["1"]);
});

test("what was only read is not written back", () => {
  setItem.call(localStorage, "a", "1,,2");
  const { value, change } = stored("a");
  expect(value()).toEqual(["1", "", "2"]);
  expect(change((items) => items)).toBe(true);
  expect(Storage.prototype.setItem).not.toHaveBeenCalled();
});

test("two changes of one press build on each other", () => {
  const { value, change } = stored("a");
  change(add("1"));
  change(add("2"));
  flush();
  expect(value()).toEqual(["1", "2"]);
  expect(localStorage.getItem("a")).toBe("1,2");
});

test("a change works on what another tab stored, even before this one heard of it", () => {
  const { change } = stored("a");
  setItem.call(localStorage, "a", "9");
  change(add("1"));
  expect(localStorage.getItem("a")).toBe("9,1");
});

test("what another tab stores shows here and leads to no write", () => {
  const { value } = stored("a");
  elsewhere("a", "5");
  expect(value()).toEqual(["5"]);
  elsewhere("a", null);
  expect(value()).toEqual([]);
  expect(Storage.prototype.setItem).not.toHaveBeenCalled();
});

test("a page that comes back reads again", () => {
  const { value } = stored("a");
  setItem.call(localStorage, "a", "5");
  dispatchEvent(new PageTransitionEvent("pageshow", { persisted: false }));
  flush();
  expect(value()).toEqual([]);
  dispatchEvent(new PageTransitionEvent("pageshow", { persisted: true }));
  flush();
  expect(value()).toEqual(["5"]);
});

test("its owner sees first what another tab stored", () => {
  const { value, change } = stored("a", (before, found) => [
    ...before,
    "|",
    ...found,
  ]);
  change(add("1"));
  elsewhere("a", "2");
  expect(value()).toEqual(["1", "|", "2"]);
});

test("a refused change holds here, later ones build on it, and the first that works stores them", () => {
  const { value, change, isRefused } = stored("a");
  full = ["a"];
  expect(change(add("1"))).toBe(false);
  flush();
  expect(value()).toEqual(["1"]);
  expect(isRefused()).toBe(true);
  expect(isRefusing()).toBe(true);
  expect(hasUnstored()).toBe(true);
  expect(localStorage.getItem("a")).toBe(null);
  expect(heldText("a")).toBe("1");
  full = [];
  expect(change(add("2"))).toBe(true);
  flush();
  expect(localStorage.getItem("a")).toBe("1,2");
  expect(isRefused()).toBe(false);
  expect(isRefusing()).toBe(false);
  expect(hasUnstored()).toBe(false);
});

test("the catalog's copy may be refused without a word: the next start loads it again", () => {
  const files = (count: number): Catalog => ({
    index: null,
    files: { "dates.json": { hash: `${count}`, data: count } },
  });
  const copy = createRoot(() => createStored(CATALOG));
  const own = stored("a");
  full = [CATALOG.key];
  expect(copy.change(() => files(1))).toBe(false);
  flush();
  expect(copy.value()).toEqual(files(1));
  expect(copy.isRefused()).toBe(true);
  expect(isRefusing()).toBe(false);
  expect(hasUnstored()).toBe(false);

  full = [CATALOG.key, "a"];
  own.change(add("1"));
  flush();
  expect(isRefusing(), "a change of the person's").toBe(true);
  expect(hasUnstored()).toBe(true);
  copy.change(() => files(2));
  flush();
  expect(isRefusing(), "said once").toBe(true);

  full = ["b"];
  copy.change(() => files(3));
  flush();
  expect(localStorage.getItem("a")).toBe("1");
  expect(isRefusing()).toBe(false);
});

test("a write of something else brings the refused change along", () => {
  const { change } = stored("a");
  full = ["a"];
  change(add("1"));
  full = [];
  stored("b").change(add("1"));
  flush();
  expect(localStorage.getItem("a")).toBe("1");
  expect(hasUnstored()).toBe(false);
});

test("several values are stored together or not at all, also later", () => {
  const a = stored("a");
  const b = stored("b");
  const other = stored("c");
  full = ["b"];
  expect(changeTogether(a.step(add("1")), b.step(add("1")))).toBe(false);
  expect(localStorage.getItem("a")).toBe(null);

  // Whatever else is written, and also when only one of the two changes
  other.change(add("1"));
  a.change(add("2"));
  flush();
  expect(localStorage.getItem("a")).toBe(null);
  expect(a.value()).toEqual(["1", "2"]);

  full = [];
  other.change(add("2"));
  flush();
  expect(localStorage.getItem("a")).toBe("1,2");
  expect(localStorage.getItem("b")).toBe("1");
});

test("another tab takes a refused change away only by storing the same key", () => {
  const a = stored("a");
  const b = stored("b");
  full = ["a"];
  a.change(add("1"));
  elsewhere("b", "7");
  expect(b.value()).toEqual(["7"]);
  expect(a.value()).toEqual(["1"]);
  expect(isRefusing()).toBe(true);
  elsewhere("a", "8");
  expect(a.value()).toEqual(["8"]);
  expect(hasUnstored()).toBe(false);
  expect(isRefusing()).toBe(false);
});

test("a refused change does not go over what another tab has stored since, even before this one heard of it", () => {
  const { change } = stored("a");
  full = ["a"];
  change(add("mine"));
  full = [];
  setItem.call(localStorage, "a", "theirs");
  stored("b").change(add("1"));
  expect(localStorage.getItem("a")).toContain("theirs");
});

test("what was refused together goes together when another tab stores a part of it", () => {
  const a = stored("a");
  const b = stored("b");
  full = ["a"];
  changeTogether(a.step(add("mine")), b.step(add("mine")));
  elsewhere("b", "theirs");
  expect(a.value()).toEqual([]);
  expect(b.value()).toEqual(["theirs"]);
  expect(hasUnstored()).toBe(false);
});

test("what another tab writes and takes back in one go is not seen", () => {
  vi.useFakeTimers();
  onTestFinished(() => void vi.useRealTimers());
  const { change, value } = stored("z");
  full = ["z"];
  change(add("mine"));
  setItem.call(localStorage, "z", "for a moment");
  dispatchEvent(new StorageEvent("storage", { key: "z" }));
  localStorage.removeItem("z");
  dispatchEvent(new StorageEvent("storage", { key: "z" }));
  vi.runAllTimers();
  flush();
  expect(value()).toEqual(["mine"]);
  expect(hasUnstored()).toBe(true);
});

test("after a refused change was stored later, another tab may still put back what was there before", () => {
  const { value, change } = stored("a");
  full = ["a"];
  change(add("mine"));
  full = [];
  stored("b").change(add("1"));
  expect(localStorage.getItem("a")).toBe("mine");
  elsewhere("a", null);
  expect.soft(value()).toEqual([]);
  change(add("later"));
  expect(localStorage.getItem("a")).toBe("later");
});
