import fs from "node:fs";
import path from "node:path";

import { jsonIn } from "~/lib/files/reading";

export type Say = (line: string) => void;

export interface Found {
  /** Below the catalog */
  path: string;
  json: unknown;
  modified: string;
}

/** Refuses what is no UTF-8, as the app does with a file that is picked. */
const utf8 = new TextDecoder("utf-8", { fatal: true });

const wordsOf = (error: unknown) =>
  error instanceof Error ? error.message : String(error);

/** Reads a catalog's folder and says what it leaves out: links, too, which `catalog-remote` would copy as links. */
export function createReader(folder: string, say: Say) {
  const at = (below: string) => path.join(folder, below);

  /** `undefined`: nothing is there that counts. */
  function kindOf(below: string) {
    try {
      const stats = fs.lstatSync(at(below));
      if (!stats.isSymbolicLink())
        return stats.isDirectory() ? "folder" : "file";
      say(`skipped ${below}: a link, not a file`);
    } catch (error) {
      say(`skipped ${below}: ${wordsOf(error)}`);
    }
  }

  /** Those in a folder, by their paths */
  function pathsIn(below: string): string[] {
    try {
      return fs
        .readdirSync(at(below))
        .toSorted()
        .map((name) => `${below}/${name}`);
    } catch (error) {
      say(`skipped ${below}: ${wordsOf(error)}`);
      return [];
    }
  }

  /** Without a word: whoever reads the folder says what is wrong with it. */
  function foldersIn(below: string): string[] {
    try {
      if (!fs.lstatSync(at(below)).isDirectory()) return [];
      return fs
        .readdirSync(at(below), { withFileTypes: true })
        .filter((entry) => entry.isDirectory())
        .map(({ name }) => `${below}/${name}`)
        .toSorted();
    } catch {
      return [];
    }
  }

  function read(below: string): Found | undefined {
    try {
      const json = jsonIn(utf8.decode(fs.readFileSync(at(below))));
      if (json !== undefined)
        return {
          path: below,
          json,
          modified: fs.statSync(at(below)).mtime.toISOString(),
        };
      say(`skipped ${below}: no JSON`);
    } catch (error) {
      say(`skipped ${below}: ${wordsOf(error)}`);
    }
  }

  return { kindOf, pathsIn, foldersIn, read };
}
