# zeiteisen's look

How zeiteisen looks since its redesign. These rules bind this app only; they
were once in ohmtools/design and moved here when that repository was cut
down to what every project shares (2026-12-13).

What every OhmTools project shares (the colour scheme, the app shell's
element groups, spacing, the logo) is in
[ohmtools/design](https://github.com/ohmtools/design): its `DESIGN.md`, and the shared components
at length in its `specs/app-shell.md`. "App shell", "Motion" and
"Components" below refer to those files; the hand-edits to shadcn's
components are its `shadcn/NOTES.md`.

## Basis

- [shadcn/ui](https://ui.shadcn.com) with style `base-vega` (Base UI
  primitives, not Radix), base colour Neutral, icons lucide, fonts Geist and
  Geist Mono. Config: [`shadcn/components.json`](https://github.com/ohmtools/design/blob/main/shadcn/components.json),
  stylesheet: [`shadcn/src/styles/ohmtools.css`](https://github.com/ohmtools/design/blob/main/shadcn/src/styles/ohmtools.css),
  imported by the app's `src/index.css` ([`shadcn/index.css`](https://github.com/ohmtools/design/blob/main/shadcn/index.css)).
- **The design's own theme on shadcn's components**: OLED black and white
  grounds, a neutral `primary`, red (`accent-red`) as the brand colour, data
  coloured by kind. The theme lives in the design's stylesheet only; components keep
  shadcn's classes apart from the hand-edits listed under "Components".
  Components that more than one app needs are shared from
  [`shadcn/src/`](https://github.com/ohmtools/design/blob/main/shadcn/src/) ("Shared components").
  Tailwind for layout plus the semantic tokens (`text-muted-foreground`,
  `border`, `bg-red`, `text-warning`); no raw colours in app code.
- Projects without shadcn (plain web pages, LaTeX, anything else) rebuild the
  same look from the tokens ([`dist/`](https://github.com/ohmtools/design/blob/main/dist/)) and the rules below.

## Colour

- **Grounds are black and white**: `background` white, OLED black (`#000`)
  in dark mode; `card`, `popover` and `surface` one step above it.
- **`primary` is neutral**: the main action is black on light, white on
  dark. Everything else is grey.
- Red text uses `destructive` (`#dc2626` light, `#ef4444` dark, readable on
  black); red fills, lines and dots use `accent-red`.
- `destructive`: red text for errors, invalid fields and destructive menu
  items. A destructive **button** is filled `accent-red` with
  `accent-red-foreground`.
- `warning`: amber text for hints and warnings ("partly picked", a broken
  rule), one line per kind of warning; never a fill.
- **Colour is never the only cue**: the kind, name or label is written on
  the block itself.
- Lines inside a grid or chart are `grid` (fainter than `border`), their
  labels `hour`, in mono.
- A mark drawn over coloured content (the now-line over blocks, faltung's
  playhead over its curves) is `accent-red` with a dot at its start, so it
  never vanishes in a fill.

## Typography

- **Geist** for text and headings (`--font-heading` is `--font-sans`),
  **Geist Mono** only for times, rooms, dates, week numbers, group numbers,
  version numbers and file endings. Bundled with the app
  (`@fontsource-variable/geist`, `@fontsource-variable/geist-mono`), never
  from a font CDN: apps run offline. Other toolchains use Geist where they
  have it, else their sans-serif.
- Three sizes, 16px only for headings and inputs on phones:

  | Use | Size | Weight |
  | --- | --- | --- |
  | Heading of a page, panel or section | 16px (`text-base`) | semibold (dialog and sheet titles: base-vega's medium) |
  | Controls, lists, tabs, menu items, body text | 14px (`text-sm`) | medium for controls, normal for text |
  | Blocks in a grid, times, hints, captions, badges | 12px (`text-xs`) | normal or medium |
  | Input, text area | 16px on phones, also turned sideways (keeps iOS from zooming in), else 14px (`text-base md:text-sm short:pointer-coarse:text-base`) | normal |

- An app sets `text-sm` on its root, so text without a size of its own is
  14px, never the browser's 16px (faltung's pages fell back to 16px and read
  too large next to zeiteisen). Formulas (KaTeX) scale with it.
- No wide letter spacing (`tracking-wider`, `tracking-widest`). Uppercase
  text is ruled out for every project, in ohmtools/design.
- Codes and names are never broken inside a word: a name wraps between words,
  and only a word still wider than its block ends in "…" (user decision,
  2026-12-22), so that nothing covers a neighbour. Classes that do not fit
  side by side are collected ("+n"). In a text, and in a list entry or button
  that wraps, a word wider than the line breaks instead (`wrap-anywhere`): a
  "…" would take what follows the name along. A list entry of one line (the
  Termin picker, timetables, profiles, own files) ends the name itself in "…",
  so what follows it (kinds, group, buttons) stays.
- A name inside a sentence is quoted in the text itself: English “…”, German
  „…“. Not in titles, button labels or file names.

## Shape and surfaces

- Three radii, from `--radius` (10px): **6px** (`rounded-sm`) blocks,
  badges, tab fields; **8px** (`rounded-md`) buttons, inputs, menus,
  popovers; **10px** (`rounded-lg`) grid frames, dialogs, drawers and sheets
  (their free corners). App icons have their own (see below).
- Only overlays float: popovers, menus, dialogs, drawers, sheets and toasts,
  all alike as frosted glass (`popup-glass`): `popover` at 72 % over a
  backdrop blurred by 24px (saturation 150 %), a 1px ring of `foreground` at
  30 % (sheets and drawers: a border of it on their free edge) and a large
  shadow (`black` at 15 %, 60 % in dark mode). Lines, fields and hovers
  inside are tints of `foreground` (`border` 12 %, `input` 15 %, `muted`
  6 %, `accent` 12 %) so they show on the glass; secondary and red text are
  stronger there than on the grounds. Why: a popover on an iPad
  (no scrim behind it) on `#0a0a0a` with a 10 % ring stood out too little
  from the black grid (user decision, 2026-10-25, against a lighter opaque
  surface and a stronger edge alone). Behind dialogs, drawers and sheets
  still a plain scrim, `black` at 40 % (70 % in dark mode), no blur.
- Inputs are base-vega's: a 1px `input` border, `rounded-md`, 36px high,
  a faint `input` fill in dark mode.
- Tabs: a `muted` track; the picked tab is one indicator (`background` with a
  small shadow, in dark mode an `input` border on `input` at 30 %) that glides
  from tab to tab. The tabs themselves stay flat.
- Buttons: destructive ones are filled red. Heights: 36px
  (`h-9`, default) on iPad and desktop, 40px on phones, 44px in a phone's
  drawer; `sm` 32px, `xs` 24px. Icon buttons of one row stand without gaps,
  in headers 8px apart. An open panel's or pressed toggle's button is filled
  `accent`.
- Focus: border `ring` plus a 3px ring of `ring` at 50 %. Disabled: 50 %
  opacity.

## Spacing

- Tailwind's 4px scale.
- **One spacing unit around every divider: 24px, 16px on phones**, on both
  sides, plus the safe areas. Change the paddings together so edges stay
  aligned.
- 16px between groups, 8px within one. Dense content (blocks in a grid) 2px
  apart, padded `py-1 px-2`.

## Icons

- [lucide](https://lucide.dev) (`lucide-react`, or the plain SVGs), as
  shipped, 16px (`size-4`, base-vega's default); muted in lists, foreground
  in headers.
- An icon-only button carries an accessible name.
