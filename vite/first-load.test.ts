import { gzipSync } from "node:zlib";
import { createBuilder, type Rollup } from "vite";
import { expect, test } from "vitest";

/** In bytes, packed as the server's proxy does it. `src/NOTES.md` says what costs how much. */
const MOST = 66_000;

const sizeOf = (code: string) => gzipSync(code).length;

/** The scripts that the page names with all that they import, and every style sheet, as `vite build` makes them */
async function built() {
  const { NODE_ENV } = process.env;
  process.env.NODE_ENV = "production";
  let bundle: Rollup.OutputBundle = {};
  const builder = await createBuilder({
    mode: "production",
    logLevel: "error",
    build: { write: false },
    plugins: [
      {
        name: "first-load",
        generateBundle(_, made) {
          if (this.environment.name === "client") bundle = made;
        },
      },
    ],
  });
  await builder.build(builder.environments.client);
  process.env.NODE_ENV = NODE_ENV;
  const chunks = Object.values(bundle).filter((it) => it.type === "chunk");
  const first = new Set(chunks.filter(({ isEntry }) => isEntry));
  for (const { imports } of first)
    for (const file of imports) first.add(bundle[file] as Rollup.OutputChunk);
  const styles = Object.keys(bundle).filter((name) => name.endsWith(".css"));
  return { scripts: [...first], styles };
}

test(
  "the first picture needs one small script, and no style sheet comes later",
  { timeout: 60_000 },
  async () => {
    const { scripts, styles } = await built();
    expect(scripts.map(({ fileName }) => fileName)).toHaveLength(1);
    expect(styles).toHaveLength(1);
    const [{ code, modules }] = scripts;
    const heaviest = Object.entries(modules)
      .map(([file, { code }]) => ({ file, size: sizeOf(code ?? "") }))
      .toSorted((one, other) => other.size - one.size)
      .slice(0, 40)
      .map(
        ({ file, size }) => `${size} ${file.replace(/^.*node_modules\//, "")}`,
      );
    expect(
      sizeOf(code),
      `packed; each on its own:\n${heaviest.join("\n")}`,
    ).toBeLessThanOrEqual(MOST);
  },
);
