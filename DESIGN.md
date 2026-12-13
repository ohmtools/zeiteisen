# zeiteisen's look

How zeiteisen looks since its redesign. These rules bind this app only; they
were once in ohmtools/design and moved here when that repository was cut
down to what every project shares (2026-12-13).

What every ohmtools project shares (the colour scheme, the app shell's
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
  grounds, a neutral `primary`, red (`accent-red`) as the one accent, data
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
- **Red is the one accent** (`accent-red`, `bg-red` / `text-red`, the same
  `#dc2626` in both modes), and only for what must stand out: today, the
  now-line, the picked day, the app tile, a dot for "update waiting", and the
  fill of destructive buttons. Never decoration, never a second red.
- **In documents and reading pages red marks what is added** to an original
  text or to a task: an added passage ("Ergänzung"), a solution, a mark drawn
  into a figure or a form. Original text and original figures carry no red.
  See "Documents" and "Reading pages".
- Red text uses `destructive` (`#dc2626` light, `#ef4444` dark, readable on
  black); red fills, lines and dots use `accent-red`.
- `destructive`: red text for errors, invalid fields and destructive menu
  items. A destructive **button** is filled `accent-red` with
  `accent-red-foreground`.
- `warning`: amber text for hints and warnings ("partly picked", a broken
  rule), one line per kind of warning; never a fill, never a counter.
- **Data told apart by colour** (zeiteisen's lecture kinds, series,
  categories) uses the data colours, a fill plus a 1px border each, in this
  order: `kind-su` neutral, `kind-ue` blue, `kind-pr` orange, `kind-tu` teal,
  `kind-s` violet, `kind-wf` lime. Text on them is `foreground`, with
  `block-kind` and `block-room` for the second and third line. The names are
  zeiteisen's; other apps use the same tokens in the same order.
- **Colour is never the only cue**: the kind, name or label is written on
  the block itself; a plot's curves are named where they are entered or
  listed, each name with a short stroke in its colour before it (no legend
  box), and a shaded area has a second cue (hatching in its border colour
  over its fill).
- Lines inside a grid or chart are `grid` (fainter than `border`), their
  labels `hour`, in mono.
- A mark drawn over coloured content (the now-line over blocks, faltung's
  playhead over its curves) is `accent-red` with a dot at its start, so it
  never vanishes in a fill.

## Typography

- **Geist** for text and headings (`--font-heading` is `--font-sans`),
  **Geist Mono** only for times, rooms, dates, week numbers, group numbers,
  version numbers and file endings (documents and reading pages add the
  numbers named there: points, pages, values, chapter and equation
  numbers). Bundled with the app
  (`@fontsource-variable/geist`, `@fontsource-variable/geist-mono`), never
  from a font CDN: apps run offline. Other toolchains use Geist where they
  have it, else their sans-serif.
- Three sizes, 16px only for headings and inputs on phones:

  | Use | Size | Weight |
  | --- | --- | --- |
  | Heading of a page, panel or section | 16px (`text-base`) | semibold (dialog and sheet titles: base-vega's medium) |
  | Controls, lists, tabs, menu items, body text | 14px (`text-sm`) | medium for controls, normal for text |
  | Blocks in a grid, times, hints, captions, badges | 12px (`text-xs`) | normal or medium |
  | Input, text area | 16px on phones (keeps iOS from zooming in), 14px from 768px (`text-base md:text-sm`) | normal |

- An app sets `text-sm` on its root, so text without a size of its own is
  14px, never the browser's 16px (faltung's pages fell back to 16px and read
  too large next to zeiteisen). Formulas (KaTeX) scale with it.
- Reading pages (long text, see "Reading pages") and documents add larger
  headings for their content; the shell around them keeps the three sizes.
- **No uppercase text and no wide letter spacing** (`uppercase`,
  `tracking-wider`, `tracking-widest`). Strip them after every `shadcn add`.
- Codes and names are never cut short or broken inside a word; what does not
  fit is collected ("+n"), not truncated.
- A name inside a sentence is quoted in the text itself: English “…”, German
  „…“. Not in titles, button labels or file names.
- **No counters and no legends**, except where a number tells things apart
  ("14 of 40 picked", "2 own").

## Shape and surfaces

- Three radii, from `--radius` (10px): **6px** (`rounded-sm`) blocks,
  badges, tab fields; **8px** (`rounded-md`) buttons, inputs, menus,
  popovers; **10px** (`rounded-lg`) grid frames, dialogs, drawers and sheets
  (their free corners). App icons have their own (see below).
- **No boxes.** Sections are split by 1px divider lines (`border`), not by
  cards, background fills or shadows. Structure comes from lines and space.
- Only overlays float: popovers, menus, dialogs, drawers, sheets and toasts,
  all alike as frosted glass (`popup-glass`): `popover` at 72 % over a
  backdrop blurred by 24px (saturation 150 %), a 1px ring of `foreground` at
  30 % (sheets and drawers: a border of it on their free edge) and a large
  shadow (`black` at 15 %, 60 % in dark mode). Lines, fields and hovers
  inside are tints of `foreground` (`border` 12 %, `input` 15 %, `muted`
  6 %, `accent` 8 %) so they show on the glass. Why: a popover on an iPad
  (no scrim behind it) on `#0a0a0a` with a 10 % ring stood out too little
  from the black grid (user decision, 2026-10-25, against a lighter opaque
  surface and a stronger edge alone). Behind dialogs, drawers and sheets
  still a plain scrim, `black` at 40 % (70 % in dark mode), no blur.
- Inputs are base-vega's: a 1px `input` border, `rounded-md`, 36px high,
  a faint `input` fill in dark mode.
- Tabs: a `muted` track; the picked tab is one indicator (`background` with a
  small shadow, in dark mode an `input` border on `input` at 30 %) that glides
  from tab to tab. The tabs themselves stay flat.
- Buttons: **ghost unless they are the main action** (default = `primary`),
  outline and secondary where shadcn uses them, destructive filled red.
  Ghost buttons in a list sit flush with the text beside them. Heights: 36px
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
