// Link preview cards and GitHub banners, from one template, as the ohmtools
// design draws them (specs/icons.md, "Link preview" and "Banner"): the
// ground, an 8px red bar along the top, the logo (`public/logo.svg`), the
// name in Geist semibold, the tagline, and a mini Mo–Fr grid with blocks
// coloured by kind. Writes each card's SVG next to this script and renders
// it with `web-shot` (headless chromium):
// - `og`, `og-share`: `public/og.png` / `public/og-share.png`, 1200×630,
//   OLED black, German (a URL has one card). PNG because WhatsApp refuses
//   SVG; keep each under 300 KB (WhatsApp's limit).
// - `social-preview`: the og card on GitHub's 1280×640, with the repository
//   under the tagline. Not served: uploaded by hand in the repository
//   settings (Social preview).
// - `banner-dark`, `banner-light`: the header of `README.md`, 1280×400 drawn
//   at twice the size, in English like the README, one per colour scheme
//   (`<picture>`): a card with rounded corners and the theme's border.
// Run by hand after a design change, commit the PNGs:
// `node scripts/og/card.mjs`. Marketing, not app UI, but in the app's
// colours.
import { execFileSync } from "node:child_process";
import fs from "node:fs";
import path from "node:path";

const here = import.meta.dirname;
const root = path.resolve(here, "../..");
const font = path.relative(
  here,
  path.join(root, "node_modules/@fontsource-variable/geist/files/geist-latin-wght-normal.woff2"),
);

// The theme's colours (`src/styles/ohmtools.css`); blocks coloured by kind,
// [fill, border].
const themes = {
  dark: {
    ground: "#000000",
    border: "#1F1F1F",
    text: "#FAFAFA",
    muted: "#A3A3A3",
    shadow: 0.32,
    kinds: {
      SU: ["#111111", "#2E2E2E"],
      Ue: ["#0D1F3C", "#2563EB"],
      Pr: ["#4A1A04", "#F97316"],
      Tu: ["#062B2A", "#0D9488"],
      S: ["#25104D", "#7C3AED"],
    },
  },
  light: {
    ground: "#FFFFFF",
    border: "#E5E5E5",
    text: "#0A0A0A",
    muted: "#737373",
    shadow: 0.14,
    kinds: {
      SU: ["#F5F5F5", "#D4D4D4"],
      Ue: ["#EFF6FF", "#3B82F6"],
      Pr: ["#FFEDD5", "#EA580C"],
      Tu: ["#F0FDFA", "#14B8A6"],
      S: ["#F5F3FF", "#8B5CF6"],
    },
  },
};

// The logo, cropped as in the header (`AppLogo`): on light grounds its ink
// turns dark and its shadow lighter, as the design's glyphs do.
const logo = fs.readFileSync(path.join(root, "public", "logo.svg"), "utf8");
function glyph(t, x, y, size) {
  let svg = logo.replace(/viewBox="[^"]*" width="512" height="512"/, 'viewBox="56 60 400 400"');
  if (t === themes.light) {
    svg = svg
      .replace('stop-color="#FFFFFF"/><stop offset="1" stop-color="#DBDBDB"', 'stop-color="#333333"/><stop offset="1" stop-color="#0A0A0A"')
      .replace('opacity="0.32"', `opacity="${t.shadow}"`);
  }
  const href = `data:image/svg+xml;base64,${Buffer.from(svg).toString("base64")}`;
  return `<image x="${x}" y="${y}" width="${size}" height="${size}" href="${href}"/>`;
}

// Mini week: [day 0–4, start row, rows, subject, kind].
const blocks = [
  [0, 0, 2, "I2", "Pr"],
  [0, 3, 2, "M1", "SU"],
  [1, 1, 2, "EM", "SU"],
  [1, 4, 2, "M1", "Ue"],
  [2, 0, 2, "ELK1", "SU"],
  [2, 2, 2, "EM", "Tu"],
  [3, 2, 3, "SDS", "S"],
  [4, 0, 2, "ELK1", "Pr"],
  [4, 3, 2, "I2", "SU"],
];

function grid(t, box, days) {
  const gap = 8;
  const rows = 6;
  const head = box.h > 400 ? 44 : 36;
  const colW = (box.w - gap * 4) / 5;
  const rowH = (box.h - head) / rows;
  const k = Math.min(1, rowH / 67);
  const out = [];
  days.forEach((day, i) => {
    const x = box.x + i * (colW + gap) + colW / 2;
    out.push(
      `<text x="${x}" y="${box.y + head - 18}" text-anchor="middle" font-size="22" font-weight="500" fill="${t.muted}">${day}</text>`,
    );
  });
  for (let r = 0; r <= rows; r++) {
    const y = box.y + head + r * rowH;
    out.push(
      `<line x1="${box.x}" x2="${box.x + box.w}" y1="${y}" y2="${y}" stroke="${t.border}" stroke-width="2"/>`,
    );
  }
  for (const [day, row, span, subject, kind] of blocks) {
    const x = box.x + day * (colW + gap);
    const y = box.y + head + row * rowH + 4;
    const h = span * rowH - 8;
    const [fill, border] = t.kinds[kind];
    out.push(
      `<rect x="${x + 1}" y="${y + 1}" width="${colW - 2}" height="${h - 2}" rx="11" fill="${fill}" stroke="${border}" stroke-width="2"/>`,
    );
    out.push(
      `<text x="${x + 14 * k}" y="${y + 32 * k}" font-size="${Math.max(18, 24 * k)}" font-weight="600" fill="${t.text}">${subject}</text>`,
    );
    out.push(
      `<text x="${x + 14 * k}" y="${y + 58 * k}" font-size="${Math.max(15, 20 * k)}" font-weight="500" fill="${t.muted}">${kind}</text>`,
    );
  }
  return out.join("\n  ");
}

// Where things go: the link preview's 1200×630 (centred on a larger card),
// the README banner's 1280×400.
const layouts = {
  card: { glyph: [64, 72, 112], name: [192, 152, 60], art: { x: 628, y: 92, w: 500, h: 446 } },
  banner: { glyph: [56, 56, 96], name: [168, 124, 52], art: { x: 700, y: 56, w: 524, h: 288 } },
};

// lines: [y, size, weight, "text" | "muted", value]
function card({ size: [width, height], theme, layout, lines, days }) {
  const t = themes[theme];
  const l = layouts[layout];
  const banner = layout === "banner";
  const dx = banner ? 0 : (width - 1200) / 2;
  const dy = banner ? 0 : (height - 630) / 2;
  const text = lines
    .map(
      ([y, size, weight, colour, value]) =>
        `<text x="${l.glyph[0] + 8}" y="${y}" font-size="${size}" font-weight="${weight}" fill="${t[colour]}">${value}</text>`,
    )
    .join("\n  ");
  // A banner is a card of its own: rounded, with the theme's border.
  const ground = banner
    ? `<clipPath id="card"><rect x="1" y="1" width="${width - 2}" height="${height - 2}" rx="24"/></clipPath>
  <g clip-path="url(#card)"><rect width="${width}" height="${height}" fill="${t.ground}"/><rect width="${width}" height="8" fill="#DC2626"/></g>
  <rect x="1" y="1" width="${width - 2}" height="${height - 2}" rx="24" fill="none" stroke="${t.border}" stroke-width="2"/>`
    : `<rect width="${width}" height="${height}" fill="${t.ground}"/>
  <rect width="${width}" height="8" fill="#DC2626"/>`;
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${width} ${height}" width="${width}" height="${height}">
  <defs>
    <style>
      @font-face { font-family: Geist; src: url("${font}") format("woff2"); font-weight: 100 900; }
      text { font-family: Geist, sans-serif; letter-spacing: -0.01em; }
    </style>
  </defs>
  ${ground}
  <g transform="translate(${dx} ${dy})">
  ${glyph(t, ...l.glyph)}
  <text x="${l.name[0]}" y="${l.name[1]}" font-size="${l.name[2]}" font-weight="600" fill="${t.text}">Zeiteisen</text>
  ${text}
  ${grid(t, l.art, days)}
  </g>
</svg>
`;
}

const de = ["Mo", "Di", "Mi", "Do", "Fr"];
const ogLines = [
  [350, 46, 600, "text", "Gruppen kombinieren,"],
  [408, 46, 600, "text", "Stundenplan"],
  [466, 46, 600, "text", "ausprobieren"],
];
const bannerLines = [
  [222, 34, 600, "text", "Try out group combinations"],
  [266, 34, 600, "text", "for your timetable"],
  [328, 22, 500, "muted", "Runs in the browser, offline, nothing is sent"],
];
const banner = (theme) => card({ size: [1280, 400], theme, layout: "banner", lines: bannerLines, days: ["Mon", "Tue", "Wed", "Thu", "Fri"] });

// [svg, size, PNG path]
const cards = {
  og: [card({ size: [1200, 630], theme: "dark", layout: "card", lines: ogLines, days: de }), "1200x630", path.join(root, "public", "og.png")],
  "og-share": [
    card({
      size: [1200, 630],
      theme: "dark",
      layout: "card",
      days: de,
      lines: [
        [340, 52, 600, "text", "Stundenplan"],
        [404, 52, 600, "text", "geteilt"],
        [480, 28, 500, "muted", "Öffnen, um die"],
        [520, 28, 500, "muted", "Gruppen anzusehen"],
      ],
    }),
    "1200x630",
    path.join(root, "public", "og-share.png"),
  ],
  "social-preview": [
    card({
      size: [1280, 640],
      theme: "dark",
      layout: "card",
      days: de,
      lines: [...ogLines, [540, 26, 500, "muted", "github.com/ohmtools/zeiteisen"]],
    }),
    "1280x640",
    path.join(here, "social-preview.png"),
  ],
  // Drawn at twice the size: sharp on high-density screens.
  "banner-dark": [banner("dark").replace(/width="1280" height="400"/, 'width="2560" height="800"'), "2560x800", path.join(here, "banner-dark.png")],
  "banner-light": [banner("light").replace(/width="1280" height="400"/, 'width="2560" height="800"'), "2560x800", path.join(here, "banner-light.png")],
};

for (const [name, [svg, size, png]] of Object.entries(cards)) {
  const source = path.join(here, `${name}.svg`);
  fs.writeFileSync(source, svg);
  execFileSync("web-shot", ["-t", "-s", size, source, png], { stdio: "inherit" });
}
