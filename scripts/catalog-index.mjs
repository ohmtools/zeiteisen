import { lstat, readdir, readFile, stat, writeFile } from "node:fs/promises";
import path from "node:path";
import { parseArgs } from "node:util";
import { createJiti } from "jiti";

const jiti = createJiti(import.meta.url);
const { shortHash, subjectsFileSchema, subjectsHash } = await jiti.import(
  "../src/lib/primitives/subject.ts",
);
const { degreeSchema, locationsSchema, semesterDatesSchema } = await jiti.import(
  "../src/lib/primitives/meta.ts",
);
const { DEGREE_EXTENSION, DEGREES_DIR } = await jiti.import("../src/lib/primitives/catalog.ts");
const { cleanName, nameFromFile, nameProblem, sameName } = await jiti.import(
  "../src/lib/primitives/name.ts",
);

const usage = "usage: npm run catalog -- <catalog-dir> [--stdout]\n";

let options;
try {
  options = parseArgs({
    allowPositionals: true,
    options: { stdout: { type: "boolean", default: false }, help: { type: "boolean", short: "h" } },
  });
} catch (error) {
  process.stderr.write(`${error.message}\n${usage}`);
  process.exit(1);
}
if (options.values.help) {
  process.stdout.write(usage);
  process.exit(0);
}
if (options.positionals.length !== 1) {
  process.stderr.write(usage);
  process.exit(1);
}
const toStdout = options.values.stdout;
const dir = options.positionals[0];

async function isLink(relative) {
  try {
    return (await lstat(path.join(dir, relative))).isSymbolicLink();
  } catch {
    return false;
  }
}

function skipLink(relative) {
  process.stderr.write(`skipped ${relative}: a link, not a file\n`);
}

async function filesIn(sub, extensions) {
  if (await isLink(sub)) {
    skipLink(sub);
    return [];
  }
  let entries;
  try {
    entries = await readdir(path.join(dir, sub), { recursive: true, withFileTypes: true });
  } catch (error) {
    process.stderr.write(`skipped ${sub}: ${error.message}\n`);
    return [];
  }
  const relative = (entry) =>
    path.relative(dir, path.join(entry.parentPath, entry.name)).split(path.sep).join("/");
  const files = [];
  for (const entry of entries) {
    if (entry.isDirectory()) continue;
    const known = extensions.some((extension) => entry.name.endsWith(extension));
    if (!entry.isFile()) skipLink(relative(entry));
    else if (known) files.push(relative(entry));
    else process.stderr.write(`skipped ${relative(entry)}: not ${extensions.join(" or ")}\n`);
  }
  return files.sort();
}

async function read(relative) {
  const file = path.join(dir, relative);
  const raw = await readFile(file, "utf8");
  const modified = (await stat(file)).mtime.toISOString();
  return { json: JSON.parse(raw), modified };
}

function timetableHash(json) {
  const parsed = subjectsFileSchema.safeParse(json);
  if (!parsed.success) {
    const [issue] = parsed.error.issues;
    throw new Error(`not a timetable the app reads (${issue.path.join(".")}: ${issue.message})`);
  }
  return subjectsHash(parsed.data);
}

const files = [];

const problems = {
  empty: "is empty",
  chars: 'contains one of < > : " / \\ | ? * or a control character',
  end: "ends with a dot or space",
  reserved: "is a reserved name on Windows",
  long: "is too long",
};

function checkPath(relative, kind) {
  for (const segment of relative.split("/")) {
    const problem = nameProblem(segment);
    if (problem) process.stderr.write(`warning: ${relative}: "${segment}" ${problems[problem]}\n`);
  }
  // Versions up to 2.2.31 did not encode the path: `#` started the fragment and
  // `%` an escape.
  if (/[#%]/.test(relative)) {
    process.stderr.write(
      `warning: ${relative}: contains # or %, app versions up to 2.2.31 cannot download it\n`,
    );
  }
  if (kind !== "timetables") return;
  const name = nameFromFile(relative);
  const shown = cleanName(name, "Timetable");
  if (shown !== name) {
    process.stderr.write(`warning: ${relative}: the app names this timetable "${shown}"\n`);
  }
}

async function add(relative, kind, hashOf = shortHash) {
  if (await isLink(relative)) {
    skipLink(relative);
    return undefined;
  }
  checkPath(relative, kind);
  try {
    const file = await read(relative);
    files.push({ path: relative, kind, hash: hashOf(file.json), modified: file.modified });
    return file.json;
  } catch (error) {
    process.stderr.write(`skipped ${relative}: ${error.message}\n`);
    return undefined;
  }
}

function readAs(relative, json, schema, list) {
  if (json === undefined) return null;
  const parsed = schema.safeParse(json);
  if (parsed.success) {
    if (list && parsed.data[list].length === 0) {
      process.stderr.write(`warning: ${relative} lists no ${list}\n`);
    }
    return parsed.data;
  }
  const [issue] = parsed.error.issues;
  const where = issue.path.length > 0 ? `${issue.path.join(".")}: ` : "";
  process.stderr.write(
    `warning: ${relative} does not match the format (${where}${issue.message})\n`,
  );
  return null;
}

// `null`: the file was skipped or is broken.
const codesByProgram = new Map();

function collectCodes(relative, json) {
  const program = relative.slice(DEGREES_DIR.length, -DEGREE_EXTENSION.length);
  const degree = readAs(relative, json, degreeSchema, "subjects");
  codesByProgram.set(
    program,
    degree && new Set(degree.subjects.map(({ code }) => code.toUpperCase())),
  );
}

// The same rule as `subjectInfoOf` and `splitVariant` in src/lib/primitives.
function knows(codes, name) {
  const key = name.toUpperCase();
  if (codes.has(key)) return true;
  const cut = key.lastIndexOf("/");
  return cut > 0 && cut < key.length - 1 && knows(codes, key.slice(0, cut));
}

function checkPrograms(relative, json) {
  const parsed = subjectsFileSchema.safeParse(json);
  if (!parsed.success) return;
  const warned = new Set();
  for (const { name, degreeProgram } of parsed.data) {
    if (!degreeProgram) continue;
    const codes = codesByProgram.get(degreeProgram);
    const file = `${DEGREES_DIR}${degreeProgram}${DEGREE_EXTENSION}`;
    const problem =
      codes === undefined
        ? `names degreeProgram ${degreeProgram}, which is no ${file}`
        : codes === null
          ? `names degreeProgram ${degreeProgram}, but ${file} was skipped or is broken (see above)`
          : knows(codes, name)
            ? null
            : `subject ${name} is not in ${file}`;
    if (problem && !warned.has(problem)) {
      warned.add(problem);
      process.stderr.write(`warning: ${relative}: ${problem}\n`);
    }
  }
}

async function checkDegreesFlat() {
  if (await isLink("degrees")) return;
  let entries;
  try {
    entries = await readdir(path.join(dir, "degrees"), { withFileTypes: true });
  } catch {
    return;
  }
  const nested = entries.filter((entry) => entry.isDirectory()).map((entry) => entry.name);
  if (nested.length === 0) return;
  for (const name of nested) {
    process.stderr.write(
      `error: ${DEGREES_DIR}${name}/: ${DEGREES_DIR} must not have subdirectories\n`,
    );
  }
  process.stderr.write("index.json not written\n");
  process.exit(1);
}

await checkDegreesFlat();
readAs("locations.json", await add("locations.json", "locations"), locationsSchema, "locations");
readAs("dates.json", await add("dates.json", "dates"), semesterDatesSchema);
for (const relative of await filesIn("degrees", [DEGREE_EXTENSION])) {
  collectCodes(relative, await add(relative, "degrees"));
}
for (const relative of await filesIn("timetables", [".json", ".timetable"])) {
  const json = await add(relative, "timetables", timetableHash);
  if (json !== undefined) checkPrograms(relative, json);
}

// Windows, macOS and iOS see such paths as one file.
files.forEach((file, i) => {
  const first = files.findIndex((other) => sameName(other.path, file.path));
  if (first !== i) {
    process.stderr.write(`warning: ${file.path} and ${files[first].path} differ only in case\n`);
  }
});

const index = { version: 1, generated: new Date().toISOString(), files };
const text = JSON.stringify(index, null, 2) + "\n";

if (toStdout) process.stdout.write(text);
else {
  await writeFile(path.join(dir, "index.json"), text);
  process.stderr.write(`wrote ${path.join(dir, "index.json")} (${files.length} files)\n`);
}
