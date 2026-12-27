import { readFileSync } from "node:fs";
import type { Plugin } from "vite";

/** The styles, their fonts and the stand-in for old browsers are none of the modules that Vite asks for theirs. */
const NO_MODULES = [
  "@fontsource-variable/geist",
  "@fontsource-variable/geist-mono",
  "tailwindcss",
  "temporal-polyfill",
];
/** Vite's list of the packages, and the app's own */
export const LICENCES = ["licenses.md", "LICENSE"];
const [LIST, OWN] = LICENCES;

const read = (file: string) =>
  readFileSync(new URL(`../${file}`, import.meta.url), "utf8");

function licenceOf(name: string) {
  const { version, license } = JSON.parse(
    read(`node_modules/${name}/package.json`),
  );
  const text = read(`node_modules/${name}/LICENSE`).trim();
  return `\n## ${name} - ${version} (${license})\n\n${text}\n`;
}

/** Beside the app lie its own licence and those of all that is in it: they ask to go with every copy. */
export const licencesPlugin = (): Plugin => ({
  name: "licences",
  apply: "build",
  config: () => ({
    environments: { client: { build: { license: { fileName: LIST } } } },
  }),
  applyToEnvironment: ({ name }) => name === "client",
  generateBundle: {
    order: "post",
    handler(_, bundle) {
      const list = bundle[LIST];
      if (list?.type !== "asset") throw new Error(`Where is ${LIST}?`);
      list.source = `${list.source}${NO_MODULES.map(licenceOf).join("")}`;
      this.emitFile({
        type: "asset",
        fileName: OWN,
        source: read(OWN),
      });
    },
  },
});
