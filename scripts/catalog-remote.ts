import { spawnSync } from "node:child_process";

import { writeIndex } from "./catalog/listing";

// Bun takes them from `.env.local`, too.
const {
  ZEITEISEN_SSH: server,
  ZEITEISEN_CATALOG_DIR: folder,
  ZEITEISEN_CATALOG_USER: user,
} = process.env;

const quoted = (text: string) => `'${text.replaceAll("'", `'\\''`)}'`;

function stop(reason: string): never {
  console.error(`error: ${reason}`);
  process.exit(1);
}

function run(command: string, args: string[], input: string | Buffer) {
  const { status, stdout, error } = spawnSync(command, args, {
    input,
    maxBuffer: Infinity,
    stdio: ["pipe", command === "tar" ? "pipe" : "inherit", "inherit"],
  });
  if (error) stop(`${command}: ${error.message}`);
  if (status !== 0) stop(`${command} ended with ${status}`);
  return stdout;
}

if (!server || !folder || !user)
  stop(
    "ZEITEISEN_SSH, ZEITEISEN_CATALOG_DIR and ZEITEISEN_CATALOG_USER have to be set, here or in .env.local",
  );
const index = writeIndex("catalog", console.error);
if (!index) process.exit(1);

// The index comes last, so that it lists nothing that is not there yet.
const paths = [...index.files.map(({ path }) => path), "index.json"];
const archive = run(
  "tar",
  // The server's user has to be able to read them, whoever may here.
  ["-C", "catalog", "--mode=a+r", "--null", "-T", "-", "-cf", "-"],
  paths.join("\0"),
);
const unpack = `cd -- ${quoted(folder)} && tar -xf -`;
run(
  "ssh",
  ["--", server, `runuser -l ${quoted(user)} -s /bin/sh -c ${quoted(unpack)}`],
  archive,
);
console.log(`${paths.length} files copied to ${folder}`);
