import { createHash } from "node:crypto";
import { readFileSync } from "node:fs";
import { readFile } from "node:fs/promises";
import { createServer, type ServerResponse } from "node:http";
import type { AddressInfo } from "node:net";
import path from "node:path";
import type { BrowserContext, Page } from "@playwright/test";

import {
  CATALOG,
  served,
  storedEntries,
  type CatalogFiles,
  type Stored,
} from "./data";

const TYPES: Record<string, string> = {
  ".css": "text/css",
  ".html": "text/html; charset=utf-8",
  ".js": "text/javascript",
  ".json": "application/json",
  ".png": "image/png",
  ".svg": "image/svg+xml",
  ".webmanifest": "application/manifest+json",
  ".woff2": "font/woff2",
  ".zip": "application/zip",
};

type HeaderRule = { matches: RegExp; headers: [string, string][] };

/** A pattern of the server's configuration, as `/assets/**` or `/{sw.js,catalog/**}` */
const matcher = (source: string) =>
  new RegExp(
    `^${source
      .replace(/[.+^$()|[\]\\]/g, "\\$&")
      .replace(/\*\*|\*/g, (stars) => (stars === "**" ? ".*" : "[^/]*"))
      .replaceAll("{", "(")
      .replaceAll("}", ")")
      .replaceAll(",", "|")}$`,
  );

/** What `static-web-server.toml` sends with which file; a later rule wins */
const headerRules = (): HeaderRule[] =>
  readFileSync(
    path.resolve(import.meta.dirname, "../static-web-server.toml"),
    "utf8",
  )
    .split("[[advanced.headers]]")
    .slice(1)
    .map((rule) => ({
      matches: matcher(/^source = "(.*)"$/m.exec(rule)![1]),
      headers: [...rule.matchAll(/^([\w-]+) = "(.*)"$/gm)]
        .filter(([, name]) => name !== "source")
        // There is no certificate here
        .map(([, name, value]): [string, string] => [
          name,
          value.replace("; upgrade-insecure-requests", ""),
        ]),
    }));

export const headersOf = (file: string): Record<string, string> =>
  Object.fromEntries(
    headerRules()
      .filter(({ matches }) => matches.test(file))
      .flatMap(({ headers }) => headers),
  );

/** A build of another commit has another script in its page than the one whose hash the rules name. */
const allowScriptsOf = (html: string, rules: Record<string, string>) =>
  Object.fromEntries(
    Object.entries(rules).map(([name, value]) => [
      name,
      value.replace(/'sha256-[^']*'/, () =>
        [...html.matchAll(/<script(?![^>]* src=)[^>]*>(.*?)<\/script>/gs)]
          .map(([, script]) => createHash("sha256").update(script))
          .map((hash) => `'sha256-${hash.digest("base64")}'`)
          .join(" "),
      ),
    ]),
  );

type Answer = { status: number; type: string | null; body: string | Buffer };

const otherVersion = (worker: Buffer) => {
  const text = worker.toString();
  const other = text.replace(
    /(version:\W?)[\da-f]{12}/,
    "$1".concat("0".repeat(12)),
  );
  if (other === text) throw new Error("The worker names no version");
  return Buffer.from(other);
};

/** The app at an address of its own, with the headers of its real server and a catalog. All of it may change while it runs. */
export class Site {
  /** The address of a running server or the folder of a build */
  from: string;
  catalog: CatalogFiles | null = served(CATALOG);
  catalogFolder = "/catalog/";
  /** What answers in place of the catalog, such as a proxy before it */
  beforeCatalog: Answer | undefined;
  /** The server does not answer, as without a network */
  isDown = false;
  /** Beyond those of the real server */
  headers: Record<string, string> = {};
  /** Another build, but for the names of its files: its worker has caches of its own. */
  isOtherVersion = false;
  /** What stands at `/` now, in place of the app's page */
  page: string | undefined;
  /** What to add to the end of a file, by its path */
  added = (_path: string) => "";
  isMissing = (_path: string) => false;
  /** The network is lost amid this file. */
  isCutOff = (_path: string) => false;
  /** Of this file only the beginning comes until `release`. */
  isSlow = (_path: string) => false;
  /** Of what the server does not say what it is */
  isTypeless = (_path: string) => false;
  /** Everything it was asked for, by path */
  readonly requests: string[] = [];
  #held: ((path: string) => boolean) | undefined;
  #waiting: (() => void)[] = [];
  #server = createServer((request, response) => {
    const { pathname } = new URL(request.url!, "http://here");
    this.requests.push(pathname);
    if (this.isDown) return request.socket.destroy();
    void this.#answer(decodeURIComponent(pathname), response);
  });

  constructor(from: string) {
    this.from = from;
  }

  static async start(from: string) {
    const site = new Site(from);
    await new Promise<void>((resolve) =>
      site.#server.listen(0, "127.0.0.1", resolve),
    );
    return site;
  }

  get origin() {
    return `http://127.0.0.1:${(this.#server.address() as AddressInfo).port}`;
  }

  get url() {
    return `${this.origin}/`;
  }

  /** Lets what is named wait until `release` */
  hold(held: (path: string) => boolean) {
    this.#held = held;
  }

  release() {
    this.#held = undefined;
    for (const go of this.#waiting.splice(0)) go();
  }

  async #answer(name: string, response: ServerResponse) {
    if (this.#held?.(name))
      await new Promise<void>((go) => this.#waiting.push(go));
    const { status, type, body } = await this.#find(name).catch(() => ({
      status: 404,
      type: null,
      body: Buffer.from("not found"),
    }));
    // The real server's rule for /assets/ names the files that exist: a 404 is not kept for a year.
    const rules = headersOf(status === 200 ? name : "/not-found");
    const isBuild = !URL.canParse(this.from) && type === TYPES[".html"];
    response.writeHead(status, {
      ...(isBuild ? allowScriptsOf(String(body), rules) : rules),
      ...(type && !this.isTypeless(name) && { "content-type": type }),
      ...this.headers,
    });
    if (this.isCutOff(name))
      return response.write(body.slice(0, 1), () => response.destroy());
    if (this.isSlow(name)) {
      response.write(body.slice(0, 1));
      await new Promise<void>((go) => this.#waiting.push(go));
      return response.end(body.slice(1));
    }
    if (status !== 200) return response.end(body);
    const isNew = this.isOtherVersion && name === "/sw.js";
    response.end(
      Buffer.concat([
        isNew ? otherVersion(Buffer.from(body)) : Buffer.from(body),
        Buffer.from(this.added(name)),
      ]),
    );
  }

  async #find(name: string): Promise<Answer> {
    if (this.isMissing(name)) throw new Error(`no ${name}`);
    if (name === "/" && this.page !== undefined)
      return { status: 200, type: TYPES[".html"], body: this.page };
    if (name.startsWith(this.catalogFolder)) {
      if (this.beforeCatalog) return this.beforeCatalog;
      const file = this.catalog?.[name.slice(this.catalogFolder.length)];
      if (file === undefined) throw new Error(`no ${name}`);
      return {
        status: 200,
        type: TYPES[".json"],
        body: Buffer.from(JSON.stringify(file)),
      };
    }
    if (URL.canParse(this.from)) {
      const answer = await fetch(new URL(name, this.from));
      return {
        status: answer.status,
        type: answer.headers.get("content-type"),
        body: Buffer.from(await answer.arrayBuffer()),
      };
    }
    const file = name.endsWith("/") ? `${name}index.html` : name;
    return {
      status: 200,
      type: TYPES[path.extname(file)] ?? null,
      body: await readFile(path.join(this.from, path.posix.normalize(file))),
    };
  }

  /** The storage of a browser that was here before. From now on the catalog comes from here, too, not from the fixture. */
  async remember(context: BrowserContext, stored: Stored) {
    await context.unroute("**/catalog/**");
    await context.setStorageState({
      cookies: [],
      origins: [{ origin: this.origin, localStorage: storedEntries(stored) }],
    });
  }

  async [Symbol.asyncDispose]() {
    this.isDown = true;
    this.release();
    this.#server.closeAllConnections();
    await new Promise((resolve) => this.#server.close(resolve));
  }
}

/** The app is on the device, for a start without a network. */
export const isKept = (page: Page) =>
  page.evaluate(async () => void (await navigator.serviceWorker.ready));

/** Asks the server for a new version, as each start of the app does and later every hour. Without a reload: a worker that is just ready would take over in the middle of it. */
export const lookForUpdate = (page: Page) =>
  page.evaluate(
    async () => void (await (await navigator.serviceWorker.ready).update()),
  );

/** What browsers write to the console about a server that does not answer */
export const NO_ANSWER =
  /interactive-widget|ERR_|Failed to load resource|Load failed|NetworkError|network connection was lost|Connection terminated|Could not connect|due to access control checks|service ?worker|module script|dynamically imported module|disallowed MIME type|FetchEvent|Fetch API cannot load/i;

/** All that lies in the storage of the browser */
export const storage = (page: Page) =>
  page.evaluate(() => ({ ...localStorage }) as Record<string, string>);

/** Any mistake of the app would do; this is one that its frame comes across. */
export const breakApp = (page: Page) =>
  page.addInitScript(() => {
    window.ResizeObserver = class {
      constructor() {
        throw new Error("broken");
      }
    } as unknown as typeof ResizeObserver;
  });
