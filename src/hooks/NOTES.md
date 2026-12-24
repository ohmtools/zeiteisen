# src/hooks — notes

Hooks own state; everything else reads it through props. Every read and write
goes through primitives `storage.ts`.

- `useProfiles` — `tt.profiles.v1` + `tt.active.v1`; its state moves live in
  `@/lib/profileState` (tested there). A locked profile refuses
  every write except unlocking. Adding timetables and profiles returns whether
  it happened: the dialogs stay open when another tab took the name or locked
  the profile meanwhile. Adds, renames and duplicates REFUSE a taken
  name (the dialogs check first; this is the guard behind them). Deleting the
  last profile starts a fresh default. Toasts fire outside state updaters (an
  updater may run twice). A write carries every timetable (~25 KB each); a
  browser that refuses it gets ONE `upload_error_storage` toast until a write
  succeeds or another tab's profiles are taken over. The active profile's
  name is written only if storage holds that profile (`saveState`): after a
  refused copy the next start opened the first profile. Profiles
  taken over from another tab are not written back, nor this tab's active
  profile with them: that put the idle tab's active profile over the one
  the user had just chosen elsewhere (or a restored backup's), so the next
  start opened the wrong one. A profile picked or changed here afterwards
  is written as ever, "Undo" back to the very list taken over included.
  Every deletion's "Undo" (profile, timetable, class) that later changes rule
  out says so in a toast: the button is gone after the press either way.
  A stored profile that no longer reads is dropped on load and overwritten by
  the next write, without a word (user decision, 2026-12-21: no user has an
  incompatible one).
- Every hook that owns a key re-reads it when ANOTHER tab writes it
  (`useStorageSync`, the `storage` event): otherwise a second open tab's next
  write throws away what the first saved (a restored backup too). All
  settings and data are synced (user decision); the language too, by a reload
  as soon as that loses nothing (`src/NOTES.md`). Only `useInstallHint`'s
  one-time flag is left out: it is read once, on the page's first render. A
  page back from the back/forward cache missed those events: `useStorageSync` reads its keys again on
  `pageshow` (`persisted`); Chromium delivers them late, on the return, so for
  the language and `useOnline` this is only a safeguard for browsers that drop
  them. Profiles keep this tab's active
  profile while it exists. A tab that takes a change over does not act on it
  again: what the change brought along (the drop of the old catalog) was
  written by the tab it came from, and arrives the same way.
- What the user set and the browser refused to store lives in this tab alone:
  every hook tells `setUnsaved` (`@/lib/reload`), so no reload the user did
  not ask for takes it away.
- `useSemesterDates` — `tt.dates.v1`, one dates file at a time. A hand upload
  sets `datesManual`, so the catalog keeps its hands off until the user asks
  for the catalog dates again. A refused dates file is a toast with zod's
  details (the settings has no panel). Only a successful write records where
  the dates came from, and only the user's own uploads ask for persistent
  storage — the catalog's first install must not trigger Firefox's prompt.
  A refused write of what the catalog installs by itself is toasted once
  until a write succeeds (it tries again on every refresh), the user's own
  every time. Own dates whose write was refused are the user's as long as
  they show (`unsavedOwn`): the catalog installs nothing over them and a
  backup says so (`sources`), while storage records nothing about them.
  Catalog dates whose write was refused go with the catalog all the same:
  a drop shows what storage holds again, the user's own dates among it.
  An uploaded file with events that end before they start is
  loaded, with a second toast naming them (`backwardEvents`): nothing shows
  them. "Use catalog dates" still downloading when a drop of the
  catalog's dates comes (ignore, another URL) or a restore reloads the page
  installs nothing; nor does a refresh whose dates arrive after an upload.
  Another tab's drop counts too: `watchStoredSetting` compares the stored
  mode and URL, since the `storage` event may come after the download.
- `useOwnData` — `tt.locations.v1` + `tt.degrees.v1`. Own locations
  are used INSTEAD of the catalog's ("Use catalog locations" drops the file;
  the catalog's copy stays cached, never shown or toasted meanwhile). Own
  degree files are several files, each REPLACING the catalog file of the
  same name (in any case), never merged (user decision; `useCatalog` builds one
  table per file, keyed by `degreeProgram`):
  `readDegrees` checks picked files without storing them, `addDegrees`
  stores them under the names the user gave (settings dialog, file name
  without `.degree` filled in); a held name, in any case, is replaced and moves last,
  removing goes by name. Both start from the files the app holds, not from
  storage: one whose write was refused stays until the reload, also while
  another tab writes the other key (each is synced on its own). Upload toasts
  say the catalog never touches own files.
- `useCatalogSources` — `tt.sources.v1` (where the dates came from,
  `datesManual`), `tt.catalogmode.v1` (the settings' cycling "Catalog":
  ignore → auto-update → freeze) and `tt.catalogurl.v1`. New catalog dates
  another tab installed are toasted here (`catalogDatesNews`), with the id
  of `useSemesterDates`' own toast, so a tab never says it twice. A refused
  write of mode or URL is toasted (`upload_error_storage`, worded for every
  write), and the URL dialog then says nothing of a saved URL. It stays set
  here until the reload or until another tab writes that very key (each of the
  three is synced on its own).
- `useCatalog` — `tt.catalog.v1`. Its scheduling and the drop-on-switch
  rule are plain code in `@/lib/refresh` (tested there). Renders from cache, refreshes on every page
  load, every 5 minutes while visible, on becoming visible again (unless the
  last refresh is under a minute old), on `online`, and when the picker or the
  import dialog opens (`refresh`, App): a tab or installed app stays open for
  days, and one read per page load offered long-replaced timetables. One
  refresh at a time; a mode or URL change restarts it and drops a running
  one. `ignore` reads nothing and hands out `Catalog.empty`; switching to it
  or to another URL empties the cache and removes catalog-installed dates
  (user decision: `freeze` is the mode that keeps catalog data). That drop is
  `dropFor`, called by the settings' handlers right before the setting is
  written, never an effect on `mode` / `url`: another tab following the
  setting would drop what the new catalog had already brought. Own files
  always stay. A first download is no news (no toast), nor is a file an own
  one replaces (own locations; an own degree file of its name): `catalogNews`.
  Locations and degree files always read the newest copy on the device, even
  under an older hash: a failed or broken download (`readableFiles`: also
  a file against its schema) keeps names and building links. A cache another tab wrote is taken over at once and toasted like an
  own refresh; this tab's next refresh starts from it. The toasts carry fixed
  ids, so a tab whose own refresh brings the same change says it once.
  `searching`: the catalog in use has not answered yet since the page
  started or it was set, so a dialog does not call missing what the first
  read may still bring (at most one `FETCH_TIMEOUT_MS`). `unreachable`: it
  answered without an index and none is cached, for the user's own URL only:
  a site served without a catalog looks just the same and says nothing.
  Frozen, the copy
  on the device stays in use, however old, also of a file the catalog dropped
  or renamed since (`frozenIndex`). **Timetables are never
  auto-updated**: the catalog only offers, on the user's click.
- `useNotes` — `tt.notes.v1`, written on every change (no debounce: a few
  KB of text). A refused write toasts once until a write succeeds again or
  another tab's notes are taken over: nothing unsaved is left here then.
- `useNow` — owns nothing: the time, every minute and at once when the page
  comes back (`visibilitychange`, `pageshow`): a phone app resumed the next
  morning showed yesterday's day for up to a minute.
- `useWhileOpen` — owns nothing: a popup's value while it is open, then the
  last one it had. A popup is on screen for its exit animation after the state
  behind it is gone; without this it showed its empty state on the way out
  ("Update for ", "in the backup: 0", the new profile's name as taken).
- `useInitialFocus` — owns nothing: a dialog's field for `initialFocus`, none
  once the device was turned: the dialog is then built anew, and would take the
  focus to its first field, scroll there and bring up the keyboard.
- `useBlockFocus` — owns nothing: gives the focus back to the grid block whose
  details opened a dialog (editor, "Copy class", module description) once it
  closes, to the block standing for it after a save (another day, a collected
  block), else to the grid; where a panel's sheet or page covers that (the
  screen was turned), to the panel. The popups cannot: what had the focus before them
  was in the details, gone by then, a tap never focuses a block, and a page
  on phones gives nothing back.
- `useSlideOnChange` — owns nothing: calls back with the direction a number
  moved (week, day, category) in a layout effect, so the animation started
  there covers the new state from its first frame; never on mount.
- `useOnline` — owns nothing; only explains the catalog, nothing waits on it.
  Read again on `pageshow` (above).
- `useShareLink` — `useStripSharedUrl` (App) strips the address bar once the
  import dialog closes: the URL never mirrors state. `useOpenedLink` (App)
  hands the import dialog the link the page was opened with, or switches to
  the profile that holds it already (`linkHolder`, the active one first),
  while rendering: the grid never shows the other profile first. Only an
  opened link hashes the timetables. `useReloadOnNewLink`
  (App): another link opened in the same tab changes the hash alone, which
  loads nothing, so the page reloads to read it. `shareLinkOf` builds the
  link button's URL in `ExportButtons`, not in App: encoding hashes every
  timetable of the profile, which the first render has no use for.
- `useInstallHint` — iOS browser tab (not standalone): one toast, once per
  device (`tt.ioshint.v1`), because Safari deletes script storage after 7
  days without a visit unless the app is on the home screen.
- `useKeyboardInset` — no state of its own to store: how far the on-screen
  keyboard covers the page (`visualViewport` against the layout viewport),
  while asked. The notes' insert bar stands on it on phones
  (`src/components/NOTES.md`, Notes). Undoes any window scroll on the way:
  the page is one viewport tall and never scrolls.
