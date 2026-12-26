import { allTexts } from "~/lib/device";
import { lastStarts } from "~/lib/start/last-starts";

import { type ReportPart, sizeText, spanText } from "./report";
import { watched } from "./watched";

const NONE_SINCE = ["none since the page started"];

const yes = (is: boolean) => (is ? "yes" : "no");
const matches = (query: string) => yes(matchMedia(query).matches);
const iso = (at: number) => new Date(at).toISOString();
/** What a browser does not know is 0 or missing. */
const ms = (time = 0) => (time ? `${Math.round(time)} ms` : "-");

/** What only some browsers tell */
interface Extras {
  standalone?: boolean;
  connection?: { effectiveType?: string };
  /** In GB */
  deviceMemory?: number;
}

function appLines(version: string) {
  const offset = -new Date().getTimezoneOffset() / 60;
  return [
    `version: ${version}`,
    `now: ${iso(Date.now())} (UTC offset ${offset}h)`,
  ];
}

function deviceLines(language: string) {
  const { standalone, connection, deviceMemory } = navigator as Extras;
  const speed = connection?.effectiveType;
  const isInstalled =
    standalone === true || matchMedia("(display-mode: standalone)").matches;
  return [
    `user agent: ${navigator.userAgent}`,
    `installed app: ${yes(isInstalled)}`,
    `language: page ${language}, browser ${navigator.languages.join(" ")}`,
    `viewport: ${innerWidth}x${innerHeight} @${devicePixelRatio}x, screen ${screen.width}x${screen.height}`,
    `dark mode: ${matches("(prefers-color-scheme: dark)")}, reduced motion: ${matches("(prefers-reduced-motion: reduce)")}`,
    `online: ${yes(navigator.onLine)}${speed ? ` (${speed})` : ""}`,
    `cpu cores: ${navigator.hardwareConcurrency ?? "-"}, memory: ${deviceMemory ? `${deviceMemory} GB` : "-"}`,
  ];
}

const timeOf = (type: string, name: string) =>
  performance.getEntriesByName(name, type)[0]?.startTime;

/** From the press on the icon or the link to the first picture and the code that comes after it */
function loadLines() {
  const [page] = performance.getEntriesByType(
    "navigation",
  ) as PerformanceNavigationTiming[];
  const [shown] = performance.getEntriesByType("visibility-state");
  const start = performance.timeOrigin;
  return [
    `navigation started: ${iso(start)} (${spanText(Date.now() - start)} ago)`,
    `how: ${page?.type ?? "-"}`,
    `at start: ${shown?.name ?? "-"}`,
    `service worker started: ${ms(page?.workerStart)}`,
    `page from: ${page?.transferSize ? "network" : "cache / service worker"}`,
    `page received: ${ms(page?.responseEnd)}`,
    `html parsed: ${ms(page?.domInteractive)}`,
    `dom content loaded: ${ms(page?.domContentLoadedEventEnd)}`,
    `load event: ${ms(page?.loadEventEnd)}`,
    `first paint: ${ms(timeOf("paint", "first-paint"))}`,
    `first contentful paint: ${ms(timeOf("paint", "first-contentful-paint"))}`,
    ...performance
      .getEntriesByType("mark")
      .map(({ name, startTime }) => `${name}: ${ms(startTime)}`),
  ];
}

/** Also of those before: the slow one was the one that made somebody look. */
const startLines = async () =>
  (await lastStarts()).map(({ at, marks }) => {
    const times = Object.entries(marks).map(
      ([name, time]) => `${name} ${time}`,
    );
    return `${iso(at)}: ${times.join(", ")}`;
  });

const returnLines = () =>
  watched().returns.map(
    ({ at, hiddenFor, nextFrame }) =>
      `${iso(at)}: hidden for ${spanText(hiddenFor)}, next frame after ${ms(nextFrame)}`,
  );

const mistakeLines = () =>
  watched().mistakes.map(({ at, message }) => `${iso(at)}: ${message}`);

const orNone = (lines: string[]) => (lines.length ? lines : NONE_SINCE);

async function workerLines() {
  const { controller } = navigator.serviceWorker;
  const registration = await navigator.serviceWorker.getRegistration();
  const states = (["active", "waiting", "installing"] as const).map(
    (which) => `${which} ${registration?.[which]?.state ?? "-"}`,
  );
  const names = await caches.keys();
  const kept = await Promise.all(
    names.map(async (name) => {
      const entries = await (await caches.open(name)).keys();
      return `cache ${name}: ${entries.length} entries`;
    }),
  );
  return [
    `controls this page: ${controller ? `yes (${controller.state})` : "no"}`,
    `registration: ${states.join(", ")}`,
    ...kept,
  ];
}

async function storageLines() {
  const { usage = 0, quota = 0 } = await navigator.storage.estimate();
  const sizes = Object.entries(allTexts())
    .map(([key, text]) => `${key}: ${sizeText(new Blob([text ?? ""]).size)}`)
    .toSorted();
  return [
    `used: ${sizeText(usage)} of ${sizeText(quota)}`,
    `persistent: ${yes(await navigator.storage.persisted())}`,
    ...sizes,
  ];
}

/** `data`: what the app holds, in numbers */
export const partsOfPage = (options: {
  version: string;
  language: string;
  data: () => string[];
}): ReportPart[] => [
  { title: "App", lines: () => appLines(options.version) },
  { title: "Device", lines: () => deviceLines(options.language) },
  {
    title: "This page load (ms since navigation start)",
    lines: loadLines,
  },
  { title: "Last starts (ms since navigation start)", lines: startLines },
  { title: "Back from the background", lines: () => orNone(returnLines()) },
  { title: "Errors", lines: () => orNone(mistakeLines()) },
  { title: "Service worker", lines: workerLines },
  { title: "Storage", lines: storageLines },
  { title: "Data", lines: options.data },
];
