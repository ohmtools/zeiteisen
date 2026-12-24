# src/components — notes

Shell layout, grid, group selection, panels. shadcn primitives in `ui/` have
their own `NOTES.md`. The design lives on the "Zeiteisen Redesign" canvas
(claude.ai artifact) and in the doc "Zeiteisen-Redesign:
Designentscheidungen"; this file keeps what the code has to hold to.

## Shell

- **The design's element groups** (ohmtools/design, DESIGN.md "Which group",
  specs/app-shell.md "Elements by step"; the copies in `ohmtools/`, never edited here): App
  names the group, the group picks the element per step. `AppShell` (header,
  content, wide sidebar, the bar at the bottom on phones, pages over
  everything, toaster, colour scheme), `Views` ("Week | General") and
  `ViewControls` (week nav or filter, the day bar on phones), `Panel`
  (groups, notes), `Area` (the settings), `Popup` (menus, popovers,
  dialogs, questions) and `toast()`. Each step has its own elements: no
  popups on phones (drawers instead), no drawers from compact on, no sidebar
  on phones, no pages of their own on wide screens.
- Full width, no max-width container. **Every step is exactly one viewport
  tall, the page never scrolls** (user decision): the grid, the panels and
  the phone pages scroll inside themselves. Every region that scrolls is
  `relative` (design rule): an absolute child without a positioned ancestor
  (`sr-only` text) would escape it and make the document taller. The root
  sets `text-sm`, so text without a size of its own is 14px. Three steps
  (`useStep()` from `@/lib/ohmtools/steps`, the `compact:` / `wide:` /
  `short:` variants of the design's stylesheet), the same content in other
  containers (user decision):
  - **Narrow** (below 40rem: phones upright, narrow windows): header with the
    profile and lock, groups, notes, settings; the grid shows one day; at the
    bottom (within thumb reach, user decision) the view tabs, the week nav
    (or the week filter) and the two-line day bar, the picked day red. A
    panel (and the settings) is a page of its own over all that, with a back
    arrow; the rest is inert under it. The page takes the focus as it opens
    and gives it back as it closes (the design's `Page`). Esc and the
    browser's back do what the arrow does, level by level (a drawer
    or dialog over the page, which runs its Cancel; the category, then the
    groups; a section, then the settings; the design's `page-history.ts`,
    its specs/app-shell.md "Back"): one history entry per open level, with
    the address and `history.state` left as they are. Esc in the notes' text
    only leaves the text (`preventDefault`). A popup over the grid gets none: back leaves the app
    (Android's closes a drawer first).
  - **Compact** (from 40rem, or under 600px height in landscape: a phone
    turned sideways, iPads upright, small laptops): the whole week, one
    header row (week nav as "‹ CW 43 [today] ›", range from `md`; what does
    not fit there goes to a second row: on an iPad upright and on a small
    phone sideways, 667px, in both languages), panels as a 380px
    sheet from the right. On `short` screens blocks show code and kinds
    only, every second hour is labelled, the header is 48px and the details
    are a sheet from the right. A second header row costs them 48px, so the
    first is kept tight (the range from 56rem, the profile's name capped at
    7rem, narrower filter tabs and divider): one holds either view from 770px
    on.
  - **Wide** (from 64rem at any height, the design's: large iPads, iPads
    in landscape also under Safari's tab and favourites bars, desktops and
    laptops; user decision 2026-12-17, needed 700px of height before; a
    short wide window is wide and `short:` at once): the week beside a 340px sidebar, **closable** (user
    decision; was always there). It opens on the notes (user decision
    2026-12-13; was the groups), elsewhere panels start closed; on a first
    visit the sidebar opens once the welcome brought a timetable in. Not
    persisted. **Its width is the user's** (user decision 2026-12-17): they
    drag its left edge, groups 300–560px, notes 300–640px (`PANEL_WIDTHS`
    in `App.tsx`; the notes' insert bar needs 300), kept per panel on this
    device in `tt.width.groups.v1` / `tt.width.notes.v1` (a plain number,
    written by the design's `Panel`; not in the backup, a device setting).
  - Panels are groups and notes only. **The settings are an area** (user
    decision, room for more settings later; was a panel): a dialog on wide
    screens beside whatever panel is open, a page on phones and compact
    screens (the design's, 2026-10-25; was a dialog from compact on).
  - Their open state is the design's (`@/lib/ohmtools/open-state`):
    `usePanels()` with one panel at a time, `useArea()` for the settings.
    Both panels share one `Panel` in App whose header and body follow the
    open one (`shownPanel` keeps the last one while a compact sheet slides
    out): switching swaps the sheet's content instead of sliding one sheet
    out and another in. What changes with a panel (the category view, the
    highlight) goes in `also`, inside the same transition.
- Header (`HeaderBrand` / `HeaderActions` in `AppShell`, entry chunk): the
  logo and the app's name as in Faltung (user decision 2026-12-16; the name
  not on phones, upright or sideways: it does not fit), a divider, the
  profile menu's trigger (profile name, chevrons; a disabled look-alike
  until the deferred chunk arrives), lock, a divider, the view tabs "Week |
  General", the week nav or the filter; right "Groups" (with its label on
  wide screens), notes, settings, 8px apart. An open panel's button is
  filled, hovered too (dark mode's ghost hover is darker than the fill). A
  first visit (one empty, unlocked profile) shows the app's name and
  settings only, and the grid's place shows the welcome with three ways in
  (catalog, import, empty timetable); a locked one keeps the header, its
  lock is the way on. With notes on the device it is no first visit: the
  header keeps its buttons, the notes would be out of reach (typed on the
  welcome, from N, it holds until their panel closes). A long profile name truncates on every step
  (`PROFILE_TRIGGER`, the full one in its `title`): from compact on the
  shell lets the brand push everything else aside.
- The panel's header is App's (`Panel` draws it): groups with "+" (add
  timetables), a category with its title, the timetable as subtitle and a
  back arrow on every step (`onBack`), notes with upload and download
  (`NotesActions`, deferred); the lock on phones. The bodies (`GroupTree`,
  `NotesSection`) are the deferred chunk's.
- Lock applies to the profile, so its button sits on every view of it (header,
  groups page), never on notes or settings. Filled while locked; the groups
  panel then says so with an "Unlock" button (user decision, was no line).
  The lock's name says what a press does, so it has no `aria-pressed`
  ("Unlock …, pressed" read as the opposite).
- `WeekNav` stays one row: ‹ · relative label ("This week", "In 4 weeks";
  opens the week picker) with "CW 43 · 19.10.–25.10." · today (icon only,
  user decision: back to this week and the phone's default day, disabled
  while both are shown, the day on phones only; on Sunday the week ahead,
  `src/lib/NOTES.md`) · ›. On phones the range shows only where it fits
  whole. In the header the label is as wide as its widest text
  (`WIDEST_WEEK`), whatever the week: paging would otherwise give the header a
  second row in some weeks and move the hours and the arrows.
  The label stays the calendar's: on Sunday the opening week reads "Next
  week". The picker is a month with ISO week numbers (`ISOWeek`: react-day-picker
  numbers an English calendar's the US way), the shown week a band,
  today red, and "This week" under a divider (user request; the calendar
  week, so on Sunday the way back to the one ending, on a phone to Sunday's
  own list); `Popup kind="popover"`, a drawer on phones, and it stays open as
  the phone is turned: App wraps the nav in the same elements on every step.
- General view: "All weeks | Even weeks | Odd weeks" takes the week nav's
  place and height, in the header its width too (one cell holds both, the
  other view's `invisible`), or a second header row in one view alone would
  move the hours; on `short` screens "All | Even | Odd" (one header row
  holds it only with less in each part, the design's rule), below 360px too
  (German is wider than the bar there). It filters G and U only (user decision): G1, G2, U1 and
  U2 stay and show their code, SH1/SH2 and listed dates stay in Other.
- Sections are split by divider lines. One
  spacing unit (24px, 16px on phones) around every divider — change the
  paddings together so edges stay aligned. Safe areas pad header, grid,
  pages, bottom bar and sheets (`viewport-fit=cover` in `index.html`).
  In the installed iOS app `AppShell` lays a fixed band of the ground over
  the status bar and the header's top 6px: without one, iOS 26 blurs and
  darkens the top edge (the design's "No haze over the status bar").
- Settings (`Settings.tsx`, the design's `Area`; design on the canvas
  "Zeiteisen Einstellungen"): five sections, the same on every step (user
  decision). Wide: a dialog of up to 1000×720 (user decision, was 760×560;
  24px off the screen's edges below that), the sections on the left
  (240px), the picked one on the right under its title with the close
  button, scrolling inside; it opens on "General" and keeps the last
  section while the app runs. Phones and compact screens: a page listing
  the sections, each row with what is set now (language, own files in use,
  catalog mode, version), each section a page one level deeper (forward /
  back transitions, back goes to the list). `useDataControls`' dialogs and
  file inputs render inside the open section, so their dialogs stand over
  the settings dialog. A step change keeps the section and them; a section
  that goes closes them for good.
  The sections: general (language tabs, the languages named in themselves;
  a note that light and dark follow the browser), own files (below them,
  after a divider, "Create with AI…" with a note), catalog (mode tabs
  "Ignore | Auto-update | Freeze", applied on pick — nothing passes through
  ignore — with its explanation; under "Source" "Catalog URL…": https, or http on
  localhost and 127.0.0.1 only, which is what the image's CSP lets through (user
  decision, 2026-12-22; no `[::1]`, a CSP cannot name it), without query
  and fragment (the files' paths go behind the address) and without
  credentials (`fetch` refuses them); an address stored earlier that breaks
  this stays and shows the field's error), backup
  ("Save backup", "Load backup…" with what a backup holds; after a divider
  "Delete data…" in red), about (name, version, GitHub mark, note, "Debug
  info"). Its dialogs open over the settings dialog. Rows are ghost buttons flush with the text; `useDataControls`
  (`DataControls.tsx`) holds their state, dialogs (`DataDialogs.tsx`) and
  hidden inputs. Own files: dates and locations one row each ("Load …"
  while the catalog's is in use, "Use catalog …" plus a trailing "own file"
  note while an own file is, disabled while the catalog is ignored; under it
  then "Load another file…", also while ignored: a catalog without dates or
  ignored left no other way off the own file, user decision, 2026-12-22); degree
  programs "Load …" / "Add …" (several `.degree` files, trailing "n own";
  after picking, a dialog asks each file's name — the `degreeProgram`
  subjects name, filled in with its file name without `.degree`, stored NFC
  like every typed name, unique in any case, noting a name that replaces a
  held file, else one that replaces a catalog file (named, in the catalog's
  spelling, which the file then takes); cancel loads none) plus "Remove own
  degree programs…", a dialog listing the files with a remove button each and
  "Remove all"; removing is immediate, the last one closes it, and the focus
  goes to the "Load …" row, the one that opened it being gone. "Create with
  AI…" (always enabled) opens `SkillDialog`, with a download of the shipped
  `zeiteisen-generator.zip` (root-based `BASE_URL` href, never relative:
  share links open the app on `/s/`). While any own file is in use a muted
  line says how they combine with the catalog. Load backup validates first
  (broken → error toast), then confirms ("Profiles now: N, in the backup: M")
  with "Save current backup first"; restoring replaces everything but the
  catalog cache and what belongs to the device (panel widths, language). "Delete data…": the reset for when storage breaks the app;
  its dialog ticks parts (none at first, `@/lib/reset`, list in
  `DataParts`, never lower than 12rem: on a landscape phone it had shrunk to
  nothing, now the dialog scrolls), offers "Save current backup first", removes and reloads.
- Error screen (`ErrorBoundary`, first chunk): title, text, Reload. Below it
  `ErrorTools` from the deferred chunk: "Save backup" and "Delete data…",
  since the settings are out of reach and no toaster runs. If that chunk does
  not load either, the screen stays with Reload alone.
- Profile menu (`ProfileMenu`, deferred; `Popup kind="popover"`, a drawer
  on phones):
  the profiles with the active one ticked and a lock on locked ones, each
  row with rename, duplicate and delete (icon buttons without gaps); "New
  profile", "Import…"; then the active profile's exports. Duplicate copies
  the active profile (another row's is picked first), unlocked, under a name
  asked with "Name 2" suggested; it works while locked. A taken name is
  refused, never suffixed. Delete asks nothing: the toast offers "Undo"
  (`restoredState`), which also drops the fresh default that deleting the
  last profile started.
- Exports (`.ics` | Link | `.profile`) live in the profile menu and work
  while locked. **Never in the header** (user decision): up there they would
  imply global state like the dates, which never leave the device. ICS over
  the lecture period also holds listed dates outside it; classes without a
  weekday are named in a warning toast (`src/lib/NOTES.md`, `ics.ts`). Link
  warns first when a timetable is outside the catalog (the receiver needs its
  file), and always with a catalog URL of one's own (user decision,
  2026-12-22): the link does not carry the address, so the list then names
  every timetable; past `MAX_SHARE_LENGTH` it is disabled and the profile file becomes
  the obvious fallback. ICS without dates asks for the range; Export stays
  off while a year is half typed (the field reads year 2, then 20, …).
- Transient feedback is a toast (`toast()` from `@/lib/ohmtools/toast`),
  never a panel; on phones above the bottom bar (`--bottom-bar`), elsewhere
  bottom right. The region they appear in, a landmark for screen readers,
  is named by `app_toasts` (`AppShell`'s `toasterLabel`). Copying the link
  toasts too (user decision), on top of the button's inline "Copied".
- An error in a dialog or in the link popup is spoken as it appears
  (`FieldError`, or a toast) and tied to its field (`brokenField`), read again
  on the way back to it. In the class editor it is only tied: Save goes to the
  first broken field, where it is read. Without a field the message is spoken
  alone: the same class twice (`role="alert"`), or a refused file, whose
  message is taken away as the next file is picked, or the same one twice
  would stay silent. In the timetable picker, below everything else there, it
  scrolls into view.
- A region that scrolls inside a dialog clips what its children draw
  outside their box: a field's 3px focus ring was cut off on the left. Such
  a region with fields in it keeps 4px of room on every side (`-m-1 p-1`,
  the degree names), the subject editor 16px at the sides (`-mx-4 px-4`): its
  `Expand` button stands 10px out to the left.
- The subject editor's row template stands on every step, not `compact:`: on a
  phone turned upright the style sheet drops it before React moves the form,
  which then grew to its full height and lost how far it was scrolled.
- Popups (`Popup`, DESIGN.md "Popups"): on phones every menu, popover,
  dialog and question is a drawer from the bottom (the content 16px under
  the swipe handle, buttons 44px, the main one on top); from compact on a
  menu or popover at its trigger, a centred dialog or question, destructive
  buttons red next to "Cancel". Leaving without choosing (a swipe down, a
  press outside, Esc, the close button, over a page the browser's back) runs
  the popup's Cancel; a dialog without a Cancel does nothing then and shows
  no swipe handle. On phones
  the long or multi-step dialogs (subject editor, import, timetable
  picker) are pages of their own (`page`), over the groups page too, their
  back arrow and the browser's back run Cancel. A popup leaves with the
  content it had (`useWhileOpen`), and starts fresh on opening, not on
  closing. One that shows names takes `wrap-anywhere`; a question has no
  `className`, its title and text bring it along. A dialog's field focused on
  opening goes through `initialFocus`:
  with `autoFocus` the popup takes the field itself for what had the focus
  before, and closing drops it to the page. The notes' popovers (link, Termin
  picker) may: they give it back to their button. The dialogs that are pages
  on phones pass none there: a focused field brings up the keyboard over a
  form just opened. A button of a dialog still
  takes presses while the dialog fades out: an action that closes it does
  nothing then. Over a dialog only another dialog or a question:
  the export's dates are the device's date fields, the subject editor's
  multi-date month opens in place (`Expand`). The grid's
  details are the one exception to `Popup` (one popover for the whole grid,
  at the pointer, below): `DetailsSheet` with the design's `PhoneDrawer`.
- **Undo before questions** (the design's): what can be brought back is
  removed at once and the toast offers "Undo" for 8 s — a profile, a
  timetable, a class (the timetable as it was, catalog origin included,
  while nothing changed it since) and notes replaced by an upload. An
  "Undo" that later changes rule out (a deletion, moved note links, notes
  typed in since the upload) says so in a toast instead of doing nothing.
  Questions stay for what cannot be undone: "Delete data…", loading a backup,
  a catalog timetable turning local.
- Popups stay mounted: one keeps showing its last content while it closes
  (`shown`), and every opening starts afresh (`wasOpen`).
- Own file extensions, JSON inside (user decision, so users tell the files
  apart): `.timetable`, `.profile`, `.backup`, `.degree`; the pickers accept
  only their own. Downloads go out as `application/octet-stream` so no browser
  appends `.json`. Catalog dates / locations and own dates / locations uploads
  stay `.json`. The `.degree` extension is never shown: a degree program is its
  bare name everywhere in the UI.
- `@/lib/ics` is only reached through `import()`, date pickers only through
  `LazyCalendar` — both stay out of the first load.

## Notes

- A panel (sidebar, sheet or page; user decision, was a strip under the grid
  on desktop). Plain text in `tt.notes.v1`, never shared (no link, no
  profile file; the backup holds it). At most `MAX_NOTES_LENGTH` characters
  (1,000,000, user decision), a count shows from 90% on.
- Right under the panel's header one muted line: on this device only, never
  in a link or a profile file. Nothing more (user decision, 2026-10-26: the
  syntax help was dropped; the insert bar shows what there is). The insert
  bar below it, right above the text (user request, 2026-10-26).
- Two faces of the same text (user decision): a read view where http(s) and
  `www.` links open in a new tab, `[text](url)` (Markdown's, user request)
  shows its text alone as the link, `- [ ]` / `- [x]` lines (GitHub's task
  syntax, `*` too, indented too) are checkboxes that tick the text itself,
  `# ` lines (up to `###`) are headings and links to a Termin are chips
  (`@/lib/notes`, `@/lib/mentions`); the text area while editing, where all
  of it is the plain text it is stored as. No edit or save button (user
  decision): every keystroke is saved. Tab onto the view opens the text area
  with the caret at the end (links and checkboxes are out of the Tab order,
  they would vanish under it); a click on the view's text
  opens the text area with the caret on that character (`caretAt`, each
  piece carries its offset as `data-start`); right of a line's last
  character at the line's end, after a link's `)` at a link's end (lines,
  links and chips carry `data-end`: they show other text than they stand
  for); a drag selection stays a
  selection for copying. Leaving the text area returns to the view, scrolled
  as far as it was; another window or tab in front is no leaving, the text
  area and its caret stay. Empty
  notes are the text area alone (its placeholder explains links, tasks and
  N). The view copies the text area's box and type so no line moves;
  headings keep the text's size for it, bold only (the design had them
  larger), and a chip with its margin is as tall as the line (24px on
  phones, 20px from `md` on); a chip too long for the line shortens its
  name, never a single date. The
  text area sits inside the panel's padding like everything else, the same
  space left, right and below (user request; a negative margin to line its
  text up with the hint shifted it left only, `w-full` kept its width). No
  underline on either, focused or not (user decision).
- **Insert bar** (design "Zeiteisen Notizen", 2026-10-25): "Task", "Heading",
  "Link", "Termin" (ghost buttons, 44px, four equal columns with the label
  under the icon on every step: side by side the German labels overran the
  340px sidebar and the 380px sheet): from compact on above the text, under
  the hint (user decisions: not at the bottom on desktop; right above the
  text field, 2026-10-26), at the bottom on phones
  within thumb reach, there **right above the keyboard** (user report: the
  keyboard covered it; `useKeyboardInset` lifts it by what the keyboard
  covers, the text area gets shorter). Task and heading put `- [ ] ` / `# `
  on the empty line the caret is on, else on a new line after it
  (`insertLine`); without a caret at the end. The buttons keep the focus off
  themselves (`preventDefault` on mousedown), so the text area keeps its
  caret. All four write through the browser's own editing (`typeOver`), and
  the text area stays while a popup of the bar is open at its caret: else
  Ctrl+Z could take back neither the insert nor what was typed before. The
  browser has one undo list for the whole page, so while the popup is open
  the list ends at the popup's fields (`beforeinput` cancelled).
  Another tab changing the notes meanwhile moves the place along
  (`movedRange`), also between several changes at once (a class edited there
  moves every link to it); is its own text gone, or its line changed on both
  sides of it, the insert goes to the end, never over foreign text.
  The caret in the text area moves along too (`movedSelection`), to where the
  text changed when its own is gone, to the next line's start when its line is.
- **Link with its own text** (user request, 2026-10-26): "Link" opens a
  popover at its button like "Termin" (`Popup kind="popover"`, a drawer on
  phones; user request: a centred dialog looked unlike the Termin picker)
  with "Text" (the selection, if any) and "Address" (`https://` added when
  no scheme is typed; anything but http(s) refused, an e-mail address too,
  `linkHref`). "Insert" writes
  `[text](url)` in place of the selection (the space around it stays, the
  line break a triple click takes along too, and so does the line's `- [ ] `
  or `# `, `linkRange`), or at the caret, spaced like
  a Termin link (`insertLink`); without text the bare address, as its own
  text where its last character would not count to it ("…/U.S."); without a
  caret on a line of its own at the end. Brackets in the text turn round,
  in the address they are escaped, so the link always ends where it should.
  Plain text, the stored shape stays a string: no migration. Hand-typed
  addresses may hold one level of brackets (Wikipedia's).
  Leaving it (Esc, a press outside, a swipe down) changes nothing and puts
  the caret or the selection back. The `Popup` stays mounted and only its fields are keyed
  per opening: a popup keyed per opening mounts already open, and its
  drawer then only slid out, never in (user report).
- **Popups from the notes open without the keyboard on phones** (user
  report): the text area's keyboard stayed up as the Termin picker took the
  focus, and the drawer then filled the screen above its own search field.
  Opening the picker or the link popup on phones blurs the text area, and
  neither autofocuses a field there (the drawer's own way on touch); a tap
  on a field brings the keyboard, the drawer lifted above it.
- **Turning the phone keeps what is open**: the caret, the link popup with its
  fields and the picker with its picks. The design's `Panel` and `Popup` move
  their content from page to sheet to sidebar, `NotesSection` stays the same
  one; closing the panel drops them.
- The caret's line is brought into view by hand (`revealCaret`), whenever the
  text area gets another size while typed in (the keyboard, a turned phone:
  the panel only restores how far it was scrolled) and when it comes back
  after a popup, scrolled as before: placing the caret scrolls nothing in
  Chromium. Another size or another tab's change moves nothing when the line
  was out of sight before (`caretInSight`): the user had scrolled away to read.
- **Links to a Termin** (user request): `@[2026-10-26 09:45 MA3 Ue 2.1]`,
  date, start time and the class in words (user decision, 2026-10-25; was
  date + hash: a hash cannot say what no longer fits). Plain text in
  `tt.notes.v1`, the stored shape stays a string: no migration. Written only
  by the picker, never typed: the brackets give the link a clear end in
  running text (user question: a space cannot end it). A time, a date or
  `@[` in the class's name is spelled so that it reads as part of the name
  (`labelName`: "Klausur 10h00", "2027/02/05"). Looked up in the
  active profile, then with switched-off classes, then in the other profiles
  (the notes belong to the device, not to a profile). Four looks:
  - in the active grid: a chip in the kind's colour, "MA3 Ue Mo 26.10.", a
    press makes every block on screen it names pulse (user request; the
    shown week, on phones the shown day; in the general view the class's
    blocks; a collected block holding one of them pulses as a whole), the
    first scrolls into view. Only when its Termin (for a link
    to several, a class, days or a span: its next one) is not on screen,
    the week view goes there first (week and phone day picked). The panel
    closes on phones and compact screens, it covers the grid;
  - switched off, or only in another profile: muted and dashed, nothing is
    wrong with the link; a press says so with "Show in groups" or "Switch to
    „Plan B“" (user decision: no warning on switching, tinkering is the
    point);
  - nowhere: red and dashed; a press says what no longer fits ("at 12:00
    instead of 12:15" when the class is there at another time) and offers
    "Link again" (the active grid's blocks of that name that day) and "Keep
    as text" (the label), never re-linked by itself.
    Past dates are struck through in every look, still pressable. The focus
    goes to the chip an action of these popups leaves in its place, without
    one to the notes.
- **Links follow their class** (user decision): App watches the profile
  changes that can hit a link (`watched`: editing, a catalog update,
  deleting a class, a timetable or a profile) and after each runs
  `followMentions` on the profiles before and after. A link to the class
  edited in the active profile follows it (same date, its new start) where
  the change is clear, toast "1 link in the notes updated" with Undo for the
  notes; a link found somewhere before and nowhere after: toast "1 link …
  now points nowhere", as the second line of the toast that offers "Undo"
  (the deletion's, "updated") where there is one: a toast of its own would
  cover that button. Nothing hit, nothing said. Renaming a timetable or a
  profile touches no link (neither is part of it); switching off and
  switching profiles are not watched.
- **Termin picker** (`MentionPicker`, the design's `Popup` kind popover: at
  the insert bar's "Termin", a drawer on phones). Opened by that button or
  by an `@` typed at a line start or after a space or bracket, also over
  marked text (`typesMention`; inside a word, an e-mail address, it stays a
  character, and so does one that Ctrl+Z or Ctrl+Shift+Z brings back).
  What is searched goes into the picker's own field, never into the note:
  the typed `@` is replaced by the finished link on a pick, kept with the
  caret after it on leaving; opened from the bar, leaving puts the caret
  back where it was. **Several at once** (user request,
  2026-10-26; was one per press, then a tab "Every date"): a press picks
  or unpicks (a box at the row's start; no kind dot beside it, it read as
  a second box), a bar at the bottom says how many and "Insert" writes the
  links, one per class (`pickedTokens`): one Termin as `@[date time
  label]`, several as `@[day day … time? label]` (the time when they share
  one; one link per time where the days alone would name a Termin not
  picked), all dates of the class in the picker (more than one) as
  `@[label]`. Enter with nothing picked inserts the first, highlighted row
  at once. Step 1: a row per class and weekday time of the active
  profile's grid (`seriesIn`, the lecture period widened to every listed
  date), a press picks its next date; a date ("9.11"), "heute"/"morgen", a
  weekday ("mi") or a week ("kw46") in the field narrows to those dates.
  "2.1" is both a day and a group: the classes of group 2.1 read it as
  their group, the rest as the day ("2.1." or "2.1.2027" is a day only; the
  line above the rows names the day only when all of them are on it); a
  day that does not exist ("31.2") is a word.
  Step 2, the calendar at a row's end: every date of the class as its label
  names it (all its weekdays and times, `datesByLabel`; a lecture and its
  exam with the same label are one), a month per line, "Pick all" above;
  picked dates filled, past ones muted AND struck through with a line of
  their own (user decision: `line-through` alone vanished in grey two-digit
  numbers), the next one ringed, those already linked with the notes' icon,
  with the start under each day once one day has several.
  Picks hold across both steps until the picker closes. Same two steps on
  every step (user decision). From the bar without a caret the links go on
  a line of their own at the end. "Pick in the timetable" was designed and
  dropped (user decision: too much).
- **Every Termin of a class** (user request, 2026-10-26): "Pick all" in the
  picker's calendar writes `@[MA3 Ue 2.1]`, no date and time. The chip
  shows the label with a repeat mark instead of a date, never struck
  through, and a press shows the class's next Termin (today's included;
  after the last one the last) in the week view. Its blocks carry the notes' mark in the week AND the general view,
  their details list the line in both. Switched off, in another profile:
  as a dated link. Gone: "Subject not found", relinkable to the active
  grid's classes of that name; still in a profile but without a date
  (`other`): "No matching date". It follows an edit of its class like a dated
  link (new label), a change of time or day leaves it as it is. Plain text,
  the stored shape stays a string: no migration (`@[…]` around anything
  but a label stays text).
- **Hidden: links to part of a label** (user request, 2026-10-26: typed by
  hand only; NOT in the UI, no hint, placeholder, help text or picker row
  for it, keep it that way). A label without date names what it gives,
  the rest is open: `@[MA3]` every MA3, `@[MA3 Ue]` every MA3 with Ue
  among its kinds ("MA3 SU,Ue" too, user decision), `@[MA3 2.1]` every MA3
  class of group 2.1; the picker's whole labels likewise (`@[MA3 SU]` takes
  grouped SU and "SU,Ue" too). Names and kinds in any case (`@[ma3 ue]`,
  user decision), dated links too. Without kinds the name
  is one word, so words in brackets stay text. The chip shows the label as
  written, in the colour of the kind it names, neutral without one; a
  press shows the next Termin of any class it fits. Followed on an edit
  only when no class fits any more, in the same shape (`@[MA3 Pr]` ->
  `@[MA4 Pr]`). Dated links stay exact but for case: the same kinds, in
  any order, and the same group or none.
- **Several dates** (the picker writes them for several picked dates of a
  class) **and, hidden, from / up to** (user requests, 2026-10-26; `+` and
  `-` typed by hand only, nowhere in the UI). A link names any number of
  days alone (`@[2026-11-05 2026-11-12 MA3 Ue]`: every fitting Termin
  those days), at most one day with `+` right after it (that day and every
  one after) and one with `-` (it and every one before); both: between
  them, or, `+` after `-` (`@[2026-12-01+ 2026-11-01- MA3]`), the two ends
  outside the gap. Days alone add to the span. One time at most, and only
  with a date: on the days alone the Termin starting then, on a bound day
  the start bounds it (`@[2026-11-09- 09:45 MA3]`). One day with a time
  and nothing else is the picker's link to one Termin (exact class); every
  other dated link fits the label as above. The chip: label, the repeat
  mark, two days then "…" (several without weekdays: "5.11., 12.11., …"),
  "ab Do 5.11.", "bis Mo 9.11.", "Mo 2.11.–Mo 30.11.", the time, cut with
  an ellipsis rather than over the panel's edge; struck through once the last day it can name is past
  (`lastDay`; never with an open `+`). A press shows the next Termin among
  them (the last when all are past); its blocks carry the notes' mark in
  the week view only (the general view has no dates). Days alone are looked
  up however far off, a span within the picker's days. Followed like a link
  to every Termin, keeping its dates and time, so its class on another
  weekday or at another time can leave it red: the toast counts a link to
  days alone as pointing nowhere then, also next to "updated" when the name
  changed too. A press on it says that the class still exists but none of
  its dates fits; "Link again" offers the active grid's classes of that name
  that meet on the link's dates, at their own time where the link's fits
  none (never one that would stay red).
- **Hidden: any order** (user request, 2026-10-26, same rule). The words in
  a link's brackets are read by their shape, wherever they stand
  (`mentionFields`, `labelParts`): `YYYY-MM-DD` with an optional `+`/`-`
  the date, `9:45` / `09:45` the start, `2.1` the group, kind codes (any
  case, `SU,Ue` or two words) the kinds, the other words the name in their
  order (`@[Ue 2026-11-05+ ma3]`). One time, group, `+` and `-` at most;
  a day that does not exist (31.11.) makes no link, the text stays.
  A name that is all kind codes ("S SU") is read from the end as the
  picker writes it. A label also reads in the picker's order from the end
  (`labelReadings`; a link fits a class when either reading does): a name
  with a word shaped like a kind or group ("WF Robotik", "Physik 1.1")
  keeps the links the picker wrote for it, released ones included.
  A link followed after an edit is written back in the picker's order.
- N anywhere outside a field, dialog or menu (App, `isNotesShortcut`; not on
  phones, the design's rule) opens
  the notes panel with the caret at the end (`flushSync` and
  `motion: false`: the text area has to be on screen to take the focus). Escape in the text area goes back to the
  grid on wide screens; in the sheet and on the page the focus stays with the
  notes and the next Escape closes them, after N onto the grid; a class's
  details open over the sheet get it, and the Escape, first.
- Download: `zeiteisen-notes-<date>.txt` (localized), `text/plain`.
- Upload: any `.txt` (`notesFromFile`): UTF-8 only, BOM dropped, CRLF made
  `\n`; not text or over `MAX_NOTES_LENGTH` = a toast, nothing changes. It
  REPLACES the notes (no merging); with notes there that differ, the toast
  offers "Undo" (while nothing was typed since) instead of a question first
  (the design's undo before questions; was a question with "Save current
  notes first"). Plain text has no schema, so no zod here.
- The on-screen keyboard covers the page instead of resizing it
  (`interactive-widget=resizes-visual` in `index.html`, the design's rule:
  the keyboard never changes the step); a drawer stands above the keyboard
  (the design's `Drawer`), the phones' insert bar too (`useKeyboardInset`,
  which also takes back the scroll a browser makes to reveal the caret:
  the page never scrolls, and that scroll pushed its top out of view). Was
  `resizes-content` for the notes' sake. Any other field the keyboard
  covers (the subject dialog's lower fields on an iPad) lifts the whole page
  while typed in: the design's `keepFieldsAboveKeyboard`, called in
  `main.tsx`; it leaves drawers and the tall notes text area alone.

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
