// Run by hand after a change of the logo, the icons are committed. Grounds and
// sizes: assets/README.md in github.com/ohmtools/design. The watch has to stay inside the
// maskable safe zone, a circle of 40 % radius.
import { execFileSync } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";

const root = path.resolve(import.meta.dirname, "..");
// User decisions (2026-12-17): a pocket watch as a line that ends in a red
// terminal, its crown, blocks in white, blue and orange, lit from above with a
// soft shadow.
const logo = fs.readFileSync(path.join(root, "public/logo.svg"), "utf8");
const favicon = fs.readFileSync(path.join(root, "public/favicon.svg"), "utf8");

const sized = (svg, size) =>
  svg.replace(/width="512" height="512"/, `width="${size}" height="${size}"`);

const onBackdrop = (fill, defs = "") =>
  logo.replace(
    "</defs>",
    `${defs}</defs>\n  <rect width="512" height="512" fill="${fill}"/>`,
  );

const apple = onBackdrop(
  "url(#backdrop)",
  '<linearGradient id="backdrop" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#313131"/><stop offset="1" stop-color="#141414"/></linearGradient>',
);
// Without a maskable icon Android shrinks the other one onto a white plate.
const android = onBackdrop("#1F1F1F");
const monochrome = logo
  .replace(/\s*<g id="shadow"[\s\S]*?<\/g>/, "")
  .replace(
    "</defs>",
    '<filter id="monochrome" filterUnits="userSpaceOnUse" x="-64" y="-64" width="640" height="640" color-interpolation-filters="sRGB"><feColorMatrix type="matrix" values="0 0 0 0 1  0 0 0 0 1  0 0 0 0 1  0.4 0.7 0.3 0 0.12" result="light"/><feComposite in="light" in2="SourceGraphic" operator="in"/></filter></defs>',
  )
  .replace('<g transform="', '<g filter="url(#monochrome)" transform="');
if (
  !/width="512" height="512"/.test(logo) ||
  !/width="512" height="512"/.test(favicon) ||
  apple === logo ||
  /id="shadow"/.test(monochrome) ||
  !/filter="url\(#monochrome\)"/.test(monochrome)
) {
  throw new Error(
    "app-icons: public/logo.svg changed shape, update the replacements",
  );
}

const icons = [
  { file: "apple-touch-icon.png", size: 180, svg: apple },
  { file: "icon-maskable-512.png", size: 512, svg: android },
  {
    file: "icon-monochrome-512.png",
    size: 512,
    svg: monochrome,
    transparent: true,
  },
  { file: "icon-192.png", size: 192, svg: favicon, transparent: true },
  { file: "icon-512.png", size: 512, svg: favicon, transparent: true },
];

const dir = fs.mkdtempSync(path.join(os.tmpdir(), "app-icons-"));
for (const { file, size, svg, transparent } of icons) {
  const source = path.join(dir, `${file}.svg`);
  fs.writeFileSync(source, sized(svg, size));
  execFileSync(
    "web-shot",
    [
      ...(transparent ? ["-t"] : []),
      "-s",
      `${size}x${size}`,
      source,
      path.join(root, "public", file),
    ],
    { stdio: "inherit" },
  );
}
fs.rmSync(dir, { recursive: true });
