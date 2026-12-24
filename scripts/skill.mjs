import { mkdir, readdir, readFile, writeFile } from "node:fs/promises";
import path from "node:path";
import { parseArgs } from "node:util";
import { zipSync } from "fflate";
import { schemaText } from "./schemas.mjs";

const usage = "usage: npm run skill [-- <out.zip>]\n";
const name = "zeiteisen-generator";
const root = path.join(import.meta.dirname, "..");
const source = path.join(root, "skill", name);
const kinds = ["timetable", "dates", "locations", "degree"];

let options;
try {
  options = parseArgs({
    allowPositionals: true,
    options: { help: { type: "boolean", short: "h" } },
  });
} catch (error) {
  process.stderr.write(`${error.message}\n${usage}`);
  process.exit(1);
}
if (options.values.help) {
  process.stdout.write(usage);
  process.exit(0);
}
if (options.positionals.length > 1) {
  process.stderr.write(usage);
  process.exit(1);
}
const out = options.positionals[0] ?? path.join(root, "public", `${name}.zip`);

for (const kind of kinds) {
  await mkdir(path.join(source, kind), { recursive: true });
  await writeFile(path.join(source, kind, "schema.json"), schemaText(kind));
}

async function collect(dir, prefix) {
  const files = {};
  const entries = await readdir(dir, { withFileTypes: true });
  entries.sort((a, b) => a.name.localeCompare(b.name));
  for (const entry of entries) {
    // The plugin's manifest (`.claude-plugin/`) stays out, too.
    if (entry.name.startsWith(".") || entry.name === "__pycache__") continue;
    const full = path.join(dir, entry.name);
    const zipped = `${prefix}/${entry.name}`;
    if (entry.isDirectory()) Object.assign(files, await collect(full, zipped));
    else if (entry.isFile()) files[zipped] = new Uint8Array(await readFile(full));
  }
  return files;
}

// One folder at the top, as Claude's skill upload expects; a fixed date, so an
// unchanged skill gives the same ZIP.
const files = await collect(source, name);
const zip = zipSync(files, { level: 9, mtime: new Date(2000, 0, 1) });
await mkdir(path.dirname(out), { recursive: true });
await writeFile(out, zip);
process.stdout.write(
  `wrote ${path.relative(process.cwd(), out)} (${Object.keys(files).length} files, ${(zip.length / 1024).toFixed(1)} KB)\n`,
);
