# src — notes

- `src/lib/primitives/` is the model (own `NOTES.md`, edit only with
  permission). Everything else is glue: hooks own state, components render,
  `src/lib/*` words and wires. No second model: import types from primitives.
- Terms: a **timetable file** is a plain `Subject[]`. A **`Timetable`** is what a
  profile holds: name + subjects with their `enabled` flag + origin + refused
  updates. A **profile** is one saved variant of the user's timetable, owning
  full copies of its timetables, nothing shared between profiles. There is no
  per-timetable grid: the grid shows every timetable of the active profile. No
  semesters.
- Students pick their index per category: at the first vote under the overlap
  rule, later free per subject. That is why any combination is allowed.
- The catalog (`VITE_CATALOG_URL`, dev copy `srv/catalog/`, mounted in
  `npm run dev` only) is optional and read-only: missing, broken or offline
  changes nothing; the user can also point it elsewhere or ignore it
  (settings). Building links and subject full names live ONLY there (or in the
  user's own files uploaded in the settings); a subject's full name comes
  only from the degree file its `degreeProgram` names (`B-EI` ->
  `degrees/B-EI.degree`, flat), never merged.
- Vite 8, React 19 with the React Compiler, TypeScript, Tailwind v4; `zod/mini`,
  never classic zod; lint and format with `oxlint` and `oxfmt`. Imports use the
  `@/` alias without extensions. TypeScript 7 removed `baseUrl`: if a tool
  (`shadcn init`) adds it back, delete it.

## The first load

- **It is the shell and the grid**: `App.tsx` imports the design's shell, the
  header, the grid, the state hooks and what they need. What the containers show
  (panel bodies, settings, profile menu, details' sheet, dialogs) comes from ONE
  deferred chunk, `components/deferred.ts`, always through `lazyDeferred`, never
  plain `lazy()`. Anything new that is not the shell or the grid goes behind that
  import, and its fallback never shifts the layout.
- A module of `src/lib/` is in the first load as a whole once App or the grid imports
  it. What only the deferred chunk needs stands in a module of its own
  (`groupToggle.ts` beside `kept.ts`, `notesEdit.ts` beside `notes.ts`,
  `mentionTexts.ts` and `mentionPicker.ts` beside `mentions.ts`).
- The design's groups load their drawer and dialog code with them (user
  decision, 2026-10-25, 208 -> 238 KB gzip): the first load should not become
  unpleasantly long, but no contortions to keep a container out of it.
- Check it after touching anything App or `main.tsx` import statically:
  `vite build`, then add up the scripts, `modulepreload`s and stylesheet
  `dist/index.html` names (gzip).
- The first render's CPU time matters as much (measured with a populated profile
  at 6x CPU throttle; a phone is that slow). Nothing App or the grid renders at
  startup may hash timetables. What one block costs multiplies by hundreds. The
  debug info (settings) shows these timings on a real device.
- "Now" is `useNow()`, never `new Date()` in render: the React Compiler caches
  that forever. No function called during render may be named `use…` unless it is
  a hook: the compiler then skips the whole component, silently (App was, over
  `useCatalogDates`).

## A new version

- It is offered, never forced (`registerType: "prompt"`): `UpdatePrompt` shows a
  toast with "Reload" that stays until used or wiped away, and an open tab keeps
  the files it started with. "Reload" in ANY tab lets the new worker take over all
  of them and drops the old files. So every tab loads its remaining chunks as it
  shows the toast (`loadLaterParts`: a new lazy chunk a form needs belongs there),
  and the other tabs reload by themselves only if nothing is lost
  (`reloadLosesNothing`); otherwise the toast stays, or comes back, and they reload
  when the user asks (user decision, 2026-12-22).
- A chunk may be missing all the same (the caches cleared, a first visit gone
  offline before the worker had the files): `vite:preloadError` ->
  `reloadForMissingPart`. Where that does not reload, the calendar says so in its
  place, an upload or export in a toast, and the next click asks for the part
  again. `ErrorBoundary` is the last way out.

## Texts

- `src/i18n.ts` is the ONLY importer of paraglide; components do
  `import { m } from "@/i18n"`.
- Every locale change reloads the page, since that keeps the locale it started
  with: `changeLocale`, another tab's switch, a restored backup, "Delete data…".
- A `{count}` that can be 1 is a plural variant (`declarations`,
  `countPlural=one` / `other`, see `picker_added`), not a second message. A name
  inside a sentence is quoted in the message itself, not in titles, button labels
  or file names (user decision, `DESIGN.md`).
- `generated/paraglide/` is generated and gitignored, outside `src/` because
  `src/` is TypeScript only; `.d.ts` are emitted so `allowJs` stays off. The
  `@paraglide/*` alias lives in `tsconfig.app.json`, `vite.config.ts` and
  `vitest.config.ts`: change all three together.
- The message-format plugin is a devDependency, loaded from `./node_modules/...`
  in `project.inlang/settings.json` (relative to the repo root). Never a URL: with
  the CDN unreachable paraglide only warns and emits no messages at all, and
  `tsc -b` does not catch it (`skipLibCheck` hides the broken `.d.ts`, `m` turns
  `any`).

## Everywhere

- Toasts only through the design's `@/lib/ohmtools/toast`, never `sonner`
  directly. One fired before `AppShell`'s toaster subscribed is replayed by
  sonner, so the state hooks may toast from the first render on.
- Tests sit beside their module, pure logic only (no component tests), and reuse
  `primitives/fixtures.test-util.ts`. What a user does in the browser is in `e2e/`.
- The link preview's origin comes from `VITE_SITE_URL` (`.env`; empty = no
  preview image, the build warns) or, in the container, from `SITE_URL` at every
  start. Its images come from `scripts/og/card.mjs`.
