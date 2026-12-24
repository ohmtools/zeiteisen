# src/components — notes

The copies in `ui/` have their own `NOTES.md`. The design lives on the "Zeiteisen
Redesign" canvas (claude.ai artifact) and in the doc "Zeiteisen-Redesign:
Designentscheidungen"; here stands what several components have to hold to, the
rest is a comment at its component.

## Shell

- App names one of the design's groups (`AppShell`, `Views`, `ViewControls`,
  `Panel`, `Area`, `Popup`, `toast()`), the group picks the element per step. How
  they behave on every step (pages, back, focus, popups, toasts) is ohmtools/design,
  `specs/app-shell.md`. The app's own arrangement (user decisions), one viewport tall
  on every step, the page never scrolls:
  - Narrow: the grid shows one day; the view tabs, the week nav or the week filter
    and the day bar stand at the bottom, within thumb reach.
  - Compact: the whole week, one header row; what does not fit there goes to a
    second one. On `short` screens that would cost 48px, so the parts are kept tight
    together (the week nav's range, the profile's name, the filter's tabs, the
    divider): one row holds either view from 770px on.
  - Wide: the week beside a sidebar that can be closed; the settings a dialog of up to
    1000×720. A short wide window is wide and `short:` at once.
- Popups: a dialog stays mounted, keeps the content it had while it closes
  (`useWhileOpen`, `shown`) and starts afresh as it opens (`wasOpen`), not as it
  closes. While it fades out its buttons still take presses: an action that closes
  it does nothing then. One that shows names takes `wrap-anywhere`; a question has
  no `className`, its title and text bring it along.
- A dialog's field focused on opening goes through `initialFocus`
  (`useInitialFocus`): with `autoFocus` the popup takes the field itself for what
  had the focus before, and closing drops it to the page. The notes' popovers may:
  they give it back to their button. Dialogs that are pages on phones (`page`) pass
  none there: a focused field brings up the keyboard over a form just opened.
- A dialog about something another tab renames, removes, changes or locks closes, for
  good and not only hidden: it would come back by itself with the unlock. Two stay
  open on a locked profile: the update, which then only shows, and the duplicate.
- **Undo before questions** (the design's rule): a profile, a timetable, a class
  and notes replaced by an upload are removed at once, and the toast offers "Undo"
  for 8 s. One that later changes rule out says so in a toast instead of doing
  nothing. Questions stay for what cannot be undone: "Delete data…", loading a
  backup, a catalog timetable turning local.
- Own file extensions with JSON inside (user decision, so users tell the files
  apart): `.timetable`, `.profile`, `.backup`, `.degree`; the pickers accept only
  their own. Dates and locations stay `.json`. `.degree` is never shown: a degree
  program is its bare name everywhere in the UI.

## Notes

- A panel (user decision). Plain text in `tt.notes.v1`, a released string: whatever
  the syntax below gains, the text stays readable as it is.
- Two faces of the same text (user decision): a read view, and the text area while
  editing, where all of it is the plain text it is stored as. No edit or save button
  (user decision): a click on the text or N starts, every key is saved. The view
  reads (`@/lib/notes`) http(s) and `www.` links, `[text](url)` (user request),
  `- [ ]` / `- [x]` task lines, whose boxes tick the text itself, `# ` headings and
  links to a Termin.
- What the insert bar writes goes through the browser's own editing (`typeOver`), so
  Ctrl+Z takes it back. Another tab may change the notes meanwhile: caret, selection
  and the place of an open popup move along with their text (`movedRange`,
  `movedSelection`), an insert never lands in another's.
- **Links to a Termin** (user request) say date, start and class in words (user
  decision, 2026-10-25: a hash cannot say what no longer fits). The brackets give the
  link a clear end in running text. The picker writes `@[2026-10-26 09:45 MA3 Ue 2.1]`
  for one Termin, `@[MA3 Ue 2.1]` for every one of a class and
  `@[2026-11-05 2026-11-12 MA3 Ue 2.1]` for several.
  - **Hidden** (user requests, 2026-10-26; typed by hand only, NOT in the interface:
    no hint, placeholder, help text or picker row, keep it that way): part of a label
    (`@[MA3]`, `@[MA3 Ue]`, `@[MA3 2.1]`), from / up to a day (`@[2026-11-05+ MA3]`,
    `@[2026-11-05- MA3]`), the words in any order and case. What each form reads and
    fits is held by `notes.test.ts` and `mentions.test.ts`.
  - The notes belong to the device, not to a profile: a link is looked up in the
    active profile, then among its switched-off classes, then in the other profiles.
    So a chip has three looks: in the kind's colour where a press shows the Termin in
    the grid; muted and dashed when its class is switched off or in another profile,
    nothing is wrong with it (user decision: no warning on switching, tinkering is the
    point); red and dashed when it points nowhere, with "Link again" and "Keep as
    text", never linked again by itself.
  - Only a link without a date marks blocks in the general view, which has no dates.
    There the details list only such links, too.

## Grid

- Mon–Fri and **Other** as a sixth column of the same width, not aligned to the hours:
  weekend events, `other` classes, SH1/SH2 and dates in the general view, anything
  outside the hours. Phones show one column, picked in the day bar, Other included.
- **The hours never move** (user decision), between views and between weeks: one floor
  for their height (`hourFloor`, `shortestMinutes`), as many header rows in both views
  and every week (`weekControl` in App, `WIDEST_WEEK`), and the all-day row is always
  there, one line, also where it is empty. One exception: a listed date shorter than
  every weekly class, in its own week.
- **Tree ↔ grid** (user decision): on wide screens, hovering or keyboard focus on a
  group cell keeps its blocks and dims all others, a class toggle without a new layout;
  so does an open category view. "Show in groups" in a block's details goes the other
  way, to the cell, and lets it flash.
- The details (one popover for the whole grid, on phones a drawer, on `short` screens a
  sheet) are the one exception to the design's `Popup`. `useBlockFocus` and
  `closingPopupMayMoveFocus` say where the focus goes from them.

## Profiles, timetables, classes

- The lock is the profile's: what changes it (cells, checkboxes, rename, removal,
  classes, the decision on an update) is disabled or hidden on every view. Exports,
  downloads and duplicating keep working.
- Any change of a class turns a catalog timetable local, without further updates. So
  editing, adding and copying into one ask first (`SubjectEditor`,
  `SubjectCopyDialog`); a local one is never asked about.
- An update is offered, never applied by itself. A class it changed arrives switched
  on, also one the user had switched off (user decision, 2026-12-21): what changes at
  the start of a semester has to be seen, it may mean changing groups.

## Motion

The app moves where state changes, never for decoration (ohmtools/design,
"Motion": one easing, half the usual speed, nothing under
`prefers-reduced-motion`). Without a library (user: "animate the app", libraries
allowed; none taken): `motion` and the like cost first load and a component per
block, of which there are hundreds. Three tools, from the design's `motion.ts`:

- View Transitions (`transition()`, in the design's groups) where the layout
  changes: the sidebar, a phone's page coming and going, the view tabs.
- The Web Animations API (`slideIn`, through `useSlideOnChange`) where only
  something new comes in: week, phone day, category view, week label.
- Plain CSS for the rest: blocks, tabs, day bar, cells, folds, now-line.

## Checking

The sizes and languages stand in `CLAUDE.md`; 360px in German has the longest
labels. Pointer events: drive them from a throwaway `public/_*.html` that
iframes `/`, or with Playwright.

Headless chromium is available. Vite binds localhost, the browser shares its
network namespace:

```sh
npx vite --port 5173 --strictPort &   # in the background
web-shot -s 1440x1100 http://localhost:5173/ <scratchpad>/page.png  # then Read it
web-shot -c http://localhost:5173/    # console output only
```

- Screenshots can't click or hover: flip a `useState` default temporarily and
  restore it.
- Populated profile: a throwaway `public/_seed.html` that fetches
  `/catalog/timetables/BEI3.json`, writes `tt.profiles.v1` / `tt.active.v1`
  (and `PARAGLIDE_LOCALE`) and renders `/` in a full-size iframe (a
  `location.href` redirect hangs headless chromium with a populated profile).
  Open menus render unreliably inside that iframe: shoot `/` directly for them.
  Without `srv/catalog/` (gitignored, may be missing): a `<script
  type="module">` in the seed page can import
  `/src/lib/primitives/fixtures.test-util.ts` and `storage.ts` and
  `saveProfiles` a profile built with `subject` / `timetable` / `profile`.
- German: `localStorage.setItem("PARAGLIDE_LOCALE","de")` before loading `/`;
  after `npm run messages` restart the dev server or it has no effect.
- Dark mode: temporarily force `classList.toggle("dark", true)` in
  `theme-provider.tsx` (headless ignores color-scheme flags), or drive
  Playwright yourself with `colorScheme: "dark"`.
- Delete throwaway `public/_*.html` files afterwards.
- Stop the dev server by PID (`ps -eo pid,args | grep "[v]ite --port"`), in a
  separate Bash call from the one that started it, never with
  `pkill -f` / `pgrep -f` (the pattern matches the calling shell).
