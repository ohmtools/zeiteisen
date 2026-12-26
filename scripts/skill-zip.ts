import fs from "node:fs";
import os from "node:os";
import path from "node:path";

/** What is used of it here: its types would be a package of their own. */
declare const Bun: {
  file: (path: string) => Blob;
  Archive: new (
    files: Record<string, { data: Blob; mode: number }>,
    options: { format: "zip" },
  ) => { bytes: () => Promise<Uint8Array> };
};

const root = path.resolve(import.meta.dirname, "..");
const NAME = "zeiteisen-generator";
/** The same skill has to give the same ZIP. */
const DATE = new Date("2000-01-01T00:00:00Z");

const target = path.resolve(
  process.argv[2] ?? path.join(root, "dist/client", `${NAME}.zip`),
);

// A ZIP holds the local time.
process.env.TZ = "UTC";
// Bun writes the date of a file on the disk, so these are copies with another one.
const copy = fs.mkdtempSync(path.join(os.tmpdir(), "zeiteisen-skill-"));
try {
  fs.cpSync(path.join(root, "skill", NAME), copy, {
    recursive: true,
    filter: (source) => !/^(?:\..*|__pycache__)$/.test(path.basename(source)),
  });
  const files = fs
    .readdirSync(copy, { recursive: true, withFileTypes: true })
    .filter((entry) => entry.isFile())
    .map((entry) => path.join(entry.parentPath, entry.name))
    .toSorted();
  const entries = files.map((file) => {
    fs.utimesSync(file, DATE, DATE);
    const below = path.relative(copy, file).replaceAll(path.sep, "/");
    return [`${NAME}/${below}`, { data: Bun.file(file), mode: 0o644 }] as const;
  });
  const archive = new Bun.Archive(Object.fromEntries(entries), {
    format: "zip",
  });
  fs.mkdirSync(path.dirname(target), { recursive: true });
  fs.writeFileSync(target, await archive.bytes());
  console.log(`${path.relative(process.cwd(), target)}: ${files.length} files`);
} finally {
  fs.rmSync(copy, { recursive: true });
}
