import { parseArgs } from "node:util";

import { isFolder, listed, textOf, writeIndex } from "./catalog/listing";

const USAGE = `Usage: bun run catalog <folder> [--stdout]

Writes <folder>/index.json, which lists the files of the catalog for the app.
Has to run again after every change in the folder.

  --stdout    prints the index and writes no file
  -h, --help  prints this`;

const say = (line: string) => console.error(line);

function argumentsOf() {
  try {
    const { values, positionals } = parseArgs({
      allowPositionals: true,
      options: {
        stdout: { type: "boolean" },
        help: { type: "boolean", short: "h" },
      },
    });
    return { ...values, folders: positionals };
  } catch {
    return { folders: [] };
  }
}

/** Whether it went well */
function run(): boolean {
  const { help, stdout, folders } = argumentsOf();
  if (help) {
    console.log(USAGE);
    return true;
  }
  const [folder] = folders;
  if (folders.length !== 1) {
    say(USAGE);
    return false;
  }
  if (!stdout) return !!writeIndex(folder, say);
  if (!isFolder(folder)) {
    say(`error: ${folder} is no folder`);
    return false;
  }
  const index = listed(folder, say);
  if (index) process.stdout.write(textOf(index));
  return !!index;
}

process.exitCode = run() ? 0 : 1;
