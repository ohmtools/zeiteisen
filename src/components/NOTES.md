# src/components — notes

The copies in `ui/` have their own `NOTES.md`. The design lives on the "Zeiteisen
Redesign" canvas (claude.ai artifact) and in the doc "Zeiteisen-Redesign:
Designentscheidungen"; here stands what several components have to hold to, the
rest is a comment at its component.

## Shell

- App names one of the design's groups (`AppShell`, `Views`, `ViewControls`,
  `Panel`, `Area`, `Popup`, `toast()`), the group picks the element per step. How
  they behave on every step (pages, back, focus, popups, toasts) is ohmtools/design,
  `specs/app-shell.md`. The app's own arrangement (user decisions):
  - Narrow: the grid shows one day; the view tabs, the week nav or the week filter
    and the day bar stand at the bottom, within thumb reach.
  - Compact: the whole week, one header row; what does not fit there goes to a
    second one. On `short` screens that would cost 48px, so the parts are kept tight
    together (the week nav's range, the profile's name, the filter's tabs, the
    divider): one row holds either view from 770px on.
  - Wide: the week beside a sidebar that can be closed. A short wide window is wide
    and `short:` at once.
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

- A block a link in the notes points at carries the notes' icon (the
  header's `StickyNote`) top right (in a narrow block the code moves left
  for it). Only the name's first line stands beside it: a first word that
  does not fit there ends in "…", the lines below have the whole block. A
  dated link marks in the week view only (the general view has no dates), a
  link to every Termin of a class in both. A collected block carries the icon
  once one of its classes is linked, its list at the classes that are.
  App works it out per render for the blocks shown, comparing only those on
  days some link names, all of them once a link names a class or a span.

- 08:00–19:00 (user decision, was 20:00), Mon–Fri plus **Other** as a sixth
  column of the same width (weekend events, `other` classes, SH1/SH2 and
  dates in the general view, anything outside the hours), not aligned to the
  hours. Phones show one column, picked in the day bar, Other included.
  The frame is open on the left, rounded on the right; the hour lines are
  `--grid`, the labels mono `--hour`, centred on their line, 19:00 just
  above it.
- **The hours never move** (user decision): one floor for every view and week
  (below), as many header rows in both views and every week (above), and the all-day row is
  always there, one line (36px, 32px on phones), also in General, where it
  explains itself ("Regular classes, whatever the week"); empty it says "No all-day
  events". Neighbouring days with the very same events share one chip
  (`@/lib/allday`). A chip shows the title only (user decision; dates and
  note are in its list); a day with several shows "+n", a press lists them (a
  popover on iPad and desktop; in the details' drawer or sheet on phones and
  `short` screens, like a block, user request); a lecture-free day wins the
  line. Then 12px to the first hour line.
- Height: the hours share the leftover height down to a floor at which the
  profile's shortest class keeps three lines whole (lines plus
  `BLOCK_PADDING`, × 60 / its minutes; two on `short` screens; never under
  24px). Every enabled weekly class counts, shown or not
  (`shortestMinutes`): one that meets in even weeks only, or stands under
  Other in General, would move the hours otherwise. A listed date counts in
  its own week only, the one time they may move: a single exam of 30 minutes
  would stretch the whole semester. The fourth line only one view has (the rhythm in
  General, "dates unclear" in the week) does not count: a block without
  the height for it puts it on the room's line, first, and where
  the width does not hold both the room goes, whole. Below the floor the body
  scrolls inside the frame (iPhone SE, Safari with its bars), day names and
  all-day row stay. The Other list never stretches the hours: it stands
  outside the row's flow and scrolls on past 19:00.
- **Colour by kind only** (user decision, was a tint per timetable): the most
  specific kind of the subject (`colourKind`: Pr, Ue, Tu, S, WF, SU), the
  kinds always also written in the block. **A name wraps between words and
  never covers a neighbour** (user decision, 2026-12-22; ran over the columns
  beside it before): it may use the padding, only a word wider than the block
  ends in "…", nothing is hyphenated. Where the height does not hold a name of
  several lines, the group keeps its line and the name ends in "…" before it;
  the room, then the rhythm, take what lines are left, whole or not at all.
  How many that are, the browser knows alone: CSS asks the height left under
  the group (a `size` container), no block is measured. In a collected block
  each name is one line. Then kinds and group, then room (mono); in General the rhythm ("even weeks",
  "G1"). Every line centred (user decision). **The room is never cut**
  (user decision): wider than the block it runs out evenly over padding,
  border and gap (`overflow-x-visible overflow-y-clip`), or it is left out
  whole (above); only the kinds truncate, never the group behind them. The rhythm and "dates unclear" are
  never cut either: where the block is too narrow they are said in one word
  ("unclear", "odd"; `Abbreviated`). In Other the date and the time take a
  line each where one does not hold both, never cut: they say when.
- **No lane narrower than 48px** (user decision, `fitDay`): a column too
  narrow for every lane of a cluster keeps its first lanes and gathers the
  rest into the last one as a dashed collected block (codes stacked, "+n"
  when they do not fit, a press lists them and each opens its details). The
  column width comes from a `ResizeObserver` on the body.
- Current week names each weekday's date: "Mo 19" in the heads, two lines
  in the phone's day bar (which keeps that height in General). Today: its
  date on red, the red now-line with its dot at the column's left edge. A lecture-free day is covered by the
  surface colour with "No lectures"; lectures there are gone (listed dates
  still meet, above the cover).
- A week without classes says so over the grid, where the next ones start
  and jumps there (`nextWeekWithEntries`, only computed for an empty week),
  on phones to the day it is shown on (`columnOf`: Other outside the hours,
  the links in the notes too).
  A profile without timetables shows its own card there. On `short` screens
  the card is one row, its button beside the text: the grid has room for about
  100px there.
- Opens on Current week inside the lecture period, General otherwise (user
  decision), until a tab is picked (`src/lib/NOTES.md`, `view.ts`).
- A horizontal touch swipe changes the day on phones, the week on compact
  screens (Current week only); never on wide ones (the design: no swipe
  gestures there), the buttons do it everywhere. On phones in Current week a
  swipe past "Other" goes on to next week's Monday, one before Monday back
  to last week's "Other" (user request), the day held as long as the week
  (`src/lib/NOTES.md`); General stops at either end. The overlay is
  `pointer-events-none` so swipes work; a pointer that moved > 10px is a
  swipe, not a click. Read from touch events, not pointer events: iOS
  cancels the pointer once it takes the move for a vertical scroll (it often
  did, user report), but still ends the touch. So a touch whose first move
  went up or down is a scroll, however it ends (`src/lib/swipe.ts`), and only
  fingers that went down on the grid count: React passes on the touches in
  its portals (the details' drawer, sheet, popover) too, and a thumb resting
  on the bar below blocked every swipe. A pen makes no touch events on
  Windows: its pointer events stand in, unless touches come with them. The
  hour box is `overflow-x-hidden`: with `overflow-y-auto` alone the days
  sliding in made it scroll sideways for a moment, which ate the swipe. The
  page itself never bounces (the design's stylesheet, DESIGN.md "App shell"):
  one viewport tall, yet iOS pulled it in its rubber band.
- Details (user decision: names NO timetable): kind badges in their colours
  and the group, the full name with the code under it, time with rhythm and
  "on now" (week view only: General does not say whether it meets this
  week), lecturer, room with building, "Map" and "Campus", "In the notes"
  (each line linking to the block, in the general view only links to every
  Termin of its class; the heading above the line under it, the
  block's own link left out of the words; "Go to note" opens the notes
  scrolled to the line, lit for a moment, also out of their text area),
  "Module description" (only with
  a degree file, opens `SubjectInfoDialog`), note, "on request"; then
  "Mention in the notes" (week view, nothing linking yet: a new task at the
  end with the link, caret after it; not locked, the notes are no part of
  the profile; opened without motion, like the N key), "Switch class off", "Edit class", "Copy class" (all three hidden
  while locked; editing and copying ask first for a catalog timetable) and
  "Show in groups".
  Both notes actions close the popup without handing the focus back to the
  block (`stay`): it would take the keys meant for the text area. "Go to
  note" puts it on the notes; on their text it would start editing. The dialogs
  opened from here (edit, copy, module description) hold it by the time the
  details are gone, and give it back to the block on closing (`useBlockFocus`).
  The open block gets a light border. A popover on iPad and desktop, opened
  where the pointer clicked (Enter / Space, a click with `detail` 0, or once
  the screen has another size: beside the block); a drawer on phones, a sheet
  on `short` screens (`DetailsSheet`, deferred). On a turned screen the hours
  scroll to the block the popover hangs on. A swipe opens nothing; one that
  changes the day closes it. Turning the screen shows them anew above an open
  panel, which becomes a sheet or page (the design's `useOpening`, `useInTurn`
  and `useBack`), the all-day row's popover too.
- **One popup for the whole grid** (state in `TimetableGrid`), not a Base UI
  popover per block: a root per block was most of the first render of a full
  grid. Blocks are `role="button"` divs that do what a trigger did by hand:
  Enter / Space, `aria-expanded`, a press on the open block closes it, on
  another moves it there (a press on a block is no outside press). Pointer
  opens leave focus where it is, key opens move it in, and shown anew on a
  turned screen the popup takes it, only not from the notes being typed; closing
  returns it to the block, or to the grid once that is gone (its class switched off):
  on the page the next Tab would start at the top. What took the focus
  meanwhile keeps it (`closingPopupMayMoveFocus`): a dialog, the notes' text pressed
  outside. A press never focuses a block (`preventDefault` on mousedown).
  A block that left the grid takes the popup with it, for good. So does a
  class another tab changed or deleted: its place in the list, which the key
  names, may be another class's by then (`stillShown`).
- **Tree ↔ grid** (user decision): on wide screens, hovering (mouse, read off
  the ruler by position so it works on locked, disabled cells too) or
  keyboard focus (`:focus-visible`) on a group cell keeps its blocks and dims
  all others — a class toggle, no re-layout; so does an open category view.
  "Show in groups" opens the groups panel on its overview, scrolls to the cell
  and flashes it: smoothly when the overview was already shown, at once when
  it has just opened (the cell mounts flashing).
- Hovering a block with the mouse gives every block of the same subject name
  (across timetables) a faint ring (user decision: subtle, nothing dimmed).
  The grid listens, not the blocks: one that goes while the mouse rests on it
  (another week, switched off) sends no "leave", and its ring stayed.
- Screen readers: a block in the hour grid carries its day (or date) and time
  as `sr-only` text, every block its timetable (nothing visible names it); a
  collected block names its day, its time span and its classes, an all-day chip
  its days. Today's date in the day heads is `aria-current="date"`.
  Hour labels are `aria-hidden`, the now-line too.
- The phones' day bar takes the keys of a tab bar: the arrows, Home and End
  pick the day, Tab stops at it once.

## Group selection

- A panel (`GroupTree`). Overview: one section per timetable (numeric name
  order): name with update (red dot: an update waits; opens `UpdateDialog`),
  pen (`TimetableDialog`: name and "Remove timetable", at once with "Undo"
  in the toast) and
  download; under it one status line (user decision): "Own timetable · no
  updates", "From the catalog · current / outdated / loading / catalog unreachable /
  catalog ignored" (a refused update counts as current), "No longer in the
  catalog" (only once the catalog itself has answered without the file). Then "Classes
  without a group" (one cell "All classes") if there are any, a ruler per
  category (ascending), "partly picked" under a ruler with dashed cells,
  "No group picked yet" right under its category, the other warnings (one
  amber line per kind, user decision, `@/lib/warnings`), "Add subject".
  Header: "+" adds timetables (`TimetablePickerDialog`).
- **A category row is a ruler, never a wrapped list.** Group `n.i` owns slice
  `[(i-1)/n, i/n]` of the row, exactly as `isOverlapping` reads it, so rows
  line up and show which combinations work. n equal grid columns, nothing
  else; what gives way is the label (`--cell-font` scales with the slice).
  Check categories 1, 2, 3, 6, 12 stacked at 1440 and 360px after touching it.
- A group cell is an on/off switch that keeps the manual pick (user
  decision): on (filled like a picked tab), off (plain), partly on (dashed).
  Switching off a partial group remembers its picked classes, switching it on
  brings them back (all classes when nothing is remembered or the subjects
  moved). Several groups on at once are fine. Session memory only, per profile
  and timetable, in App (`@/lib/groupToggle`): `GroupTree` is gone whenever its
  panel is closed; it moves along with a rename, a reload forgets it, and so
  does switching one of the group's classes on by itself.
- With two or more used groups a tri-state icon next to the category's name
  switches all of them: every group on → all off, each remembering a partial
  pick; otherwise the groups that are off come back on with their pick.
  Disabled while locked.
- Category view (the chevron at the category): the same ruler, a search,
  every subject (same name and kinds) as a fold with its used groups as
  badges (amber when it breaks a rule: several groups, or every class off),
  at most half the row wide, wrapping into more lines (twelve of category 12
  overflowed the panel); the name with its kinds behind it wraps in the rest.
  Open: per used group "Only this one" and its classes with a checkbox and a
  pen; "Show other groups · n" adds the rest, each switchable alike. One row
  per entry, never merged (user decision): a class listed twice with
  different slots is two rows, told apart by the time (of several dates the
  first's: "3 dates from Wed, 21.10. 08:00") and the rhythm; a line too long
  for the panel wraps.
- Any subject change turns a catalog timetable local (no more updates), so
  for one the user is asked first, on "Add subject", the pen or the block's
  "Edit class", before the editor opens (user decision: never after the
  changes are made). Adding suggests a new empty timetable instead (user
  decision), "Add to BEI3 anyway" is the other way; a local timetable is
  never asked about. `SubjectEditor` (in `AppDialogs`) holds the request,
  the question and the editor, read against the current timetables: what it
  is about renamed, removed or changed in another tab, it closes, as
  `TimetableDialog`, `UpdateDialog` and a profile's rename and duplicate do.
  That tab locking the profile closes them too, and the copy dialog, but for
  the update (it only shows then) and the duplicate. "Add timetables" closes
  when its profile is renamed, removed or locked there: it would add to the
  next one. For good, never only hidden: they came back by themselves with
  the unlock.
- **Copy class** (user request, `SubjectCopyDialog`, from a block's
  details): a dialog lists the active profile's timetables, a press on one
  copies the whole class there (every date of it, switched on), and the
  toast offers "Edit" for the copy: identical blocks cannot be told apart.
  A catalog timetable asks first, in the editor's words; Cancel goes back
  to the list. Every timetable can be picked, the class's own too (user
  decision: the copy is there to be edited next), so a timetable may hold a
  class twice. Below the list "To a new timetable".
- Subject editor: every opening starts from the stored subject (the
  editor stays mounted while closed, and the same timetable and index may
  name another class by now, or none: "Add" again); like the link popup,
  only its fields are keyed per opening. A text with an apostrophe right
  before `,`, `]` or `}` (`breaksHash`) is refused at its own field, a date
  without its full year (`isClassDate`) too. A refused press on Save scrolls
  to the first broken field and focuses it: the form is longer than the
  screen, and the messages stand at the fields, tied to them for screen
  readers. Kinds and dates have no field: the first kind and "Add date" take
  the focus. Save stays off while the form
  gives the subject back as stored or merely trimmed (a file's trailing
  space is no change that should end catalog updates).
- Subject editor: an optional "Degree program" select (None + every degree
  file on the device, by its bare name, after the name because it decides the
  name hints). The draft's own value stays listed even when its file is not
  on the device, so an edit never drops it silently.
- `SuggestInput` counts as open only while a suggestion fits: Base UI hides
  the rest of the form from screen readers as long as the list is open.
- Screen readers: each category ruler is a `group` labelled by its category
  line; a cell with some of its classes picked is `aria-pressed="mixed"`. The
  icon buttons name their timetable ("Download BEI3"). The jump's flash and
  scroll respect `prefers-reduced-motion`.
- The groups panel never loses the focus: a category takes it as it opens and
  hands it to its chevron on the way back (on phones too, from the back
  arrow); a rename and an update end on the timetable's pen, a removal, the
  first timetables added from the empty panel and "Unlock" on the panel's
  content. In a category an edited class ends on its
  pen, renamed on its new fold, a deleted one on its subject's fold; without
  either on the panel's content. A class whose group leaves the fold as it is
  switched off hands it to "Show other groups".
- Lock applies to the profile: cells, checkboxes, rename, removal, subject
  edits and update decisions are disabled or hidden; exports and downloads
  keep working.

## Profiles and timetables in

- `TimetablePickerDialog` is the ONLY way a timetable enters a profile (new
  profile or add), one row per source (see `src/lib/NOTES.md`): a search,
  then new rows (uploads, empties; never searched away: nothing would seem to
  happen), the catalog by folder ("Catalog · B-EI",
  its top level first) with its change date, then "From other profiles" ("Copy from “X” · 14 of 40
  picked"). Content the profile holds already is greyed out ("Already in the
  profile"); the profile's own copies are not listed. Below: "Empty
  timetable", "Upload file…", "Let an AI create it…". Offline, or when the
  user's own catalog URL gives no index: "Catalog unreachable" with "Try
  again"; never for the built-in catalog, a site may have none, nor, like the
  import's offline warning, while the catalog is ignored: going online would
  bring nothing. Before the catalog's first answer an empty list says "Loading
  the catalog…". A new
  empty timetable is created only if still checked on confirm. A confirm or
  upload still waiting on a download when the dialog closes is dropped,
  never applied late. When no pick could be downloaded the dialog stays open
  with its picks: no empty profile instead (nothing picked at all may start
  one). Enter in the name confirms, as in every other name field.
- Opening the picker or the import asks the catalog again: the page may have
  read the index hours ago.
- `ImportDialog` always creates a NEW profile: a profile file imports at once;
  a link asks for the name and shows per timetable where its content is found
  (a local copy, the catalog, or missing — upload it right there, a file
  the link does not name says so; "Loading
  the catalog…" until the catalog has answered; with a timetable still
  looked for, "Import" waits for that answer: it would be left out). When no timetable could be
  fetched nothing is created and the link stays for another try.
- `UpdateDialog`: "New", "Changed" (old → new per field: a class whose
  `SubjectID` pairs up uniquely, `diffSubjects`) and "Dropped", then "Later",
  "Reject" (never offered again for that version) and "Apply". Never applied
  by itself. A class the update changed arrives switched on, also one the
  user had switched off (user decision, 2026-12-21): what changes at the start
  of a semester has to be seen, it may mean changing groups.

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

- Week and phone day: the day heads' labels, the columns' contents (never the
  hour lines or borders) and the all-day row slide in from the side the week
  moved to (the general view counts as after every week: second tab), one
  column 24ms after the other. The week nav's label slides with them.
- Blocks fade and zoom in when they mount (a group switched on, another filter,
  a collected block split up, the first paint); dimming and the related ring
  ease; hover lifts the colour a little, a press shrinks it a little. CSS only:
  a block's cost multiplies by hundreds.
- Tabs: one indicator glides to the picked tab (`ui/tabs.tsx`); the phones'
  day bar: the red pill glides from day to day (each date eases to its own
  colour, never inheriting the button's mid-fade grey).
- Wide sidebar: slides in and out from the right, the grid takes its new
  width at once (a crossfade of the two widths showed every block twice).
  Phones: a panel's page comes in from the right, back goes the other way.
- Groups: the category view slides in from the right and back from the left;
  a subject's fold opens by its height; cells ease between on, off and
  partial and give a little under a press.
- The now-line's dot pulses slowly and the line glides on with the minute.
  Welcome and empty-grid cards rise in.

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
