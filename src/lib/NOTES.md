# src/lib — notes

App glue over `src/lib/primitives/`: words, wires and render-prepares what the
primitives compute. Pure, no React. Never defines a domain type or
re-implements primitive logic.

- `catalog.ts` — the ONE fetcher (`VITE_CATALOG_URL`, default `catalog/`),
  shared by every hook that reads the catalog. `catalogNews`: which catalog
  files in use a cache change brought a new version of (not a first download,
  not a drop, not a file an own one replaces), for this tab's refresh and
  another tab's alike. `catalogDatesNews`: another tab installed newer
  catalog dates (not a first install, a removal or a switch from or to own
  dates, nor a restored backup's: the cached index must list them). `frozenIndex`: the index a frozen device goes by, the catalog's plus
  the locations and degree files it holds that the catalog no longer lists.
  `readableFiles`: a locations or degree file that does not match its schema
  counts as a failed download, so the copy on the device stays.
  `dropCatalogResponses`: the service worker keeps the catalog's answers in a
  cache of its own; it goes wherever the user drops the catalog (deletion,
  another URL, ignore, such a restore), or an offline start brings the old
  index right back.
- `catalogStatus.ts` — the status line of a timetable in the groups.
- `layout.ts` — grid blocks (`Entry`: timetable name + subject index, since
  `SubjectID` is not unique). Hours fixed 8–19, Mon–Fri columns plus `other`
  as a column of its own: weekly classes by weekday, then listed dates by
  date (user decision, 2026-12-22; by weekday the next exam was not the first). Listed dates with the same slot
  merge into one block in the general view. `columnOf`: the column a block is
  shown in, `other` outside the hours whatever its day. `fitDay` puts a laid
  out day into a column of a given width: no lane under `MIN_LANE_PX` (48px), the rest of a
  cluster gathered into its last lane as a collected block. `colourKind`: the
  kind a block is coloured by (Pr, Ue, Tu, S, WF, SU; `kinds.ts` holds the
  class names). `weekFilterMatches`: the general view's filter, G and U only.
  `nextWeekWithEntries`: where an empty week's next classes are (only asked
  for an empty week, it walks up to a year). `shortestMinutes`: the shortest
  weekly class of the profile, shown or not, or listed date shown, for the
  hours' floor.
- `allday.ts` — the all-day row's chips: neighbouring columns with the very
  same events share one, a lecture-free event leads its day.
- `subjects.ts` — words for subjects. `subjectName` spells a code out from
  the lookup tables in `primitives/overrides.ts` (only the file its
  `degreeProgram` names; unknown codes stay themselves, `/` variants spell out
  their base and keep the variant). `isClassDate`: whether a listed date can
  be meant (years 2000 to 2099). A year typed with two digits is year 26, a
  date to the schema, which stays as it is: the editor refuses it, and a
  stored one stretches no walk week by week.
- `warnings.ts` — wording of the primitives' warning data only. ONE line per
  kind of warning (user decision; "more than one group" was once a line per
  subject, then per category): a timetable arrives with every group selected,
  and a line each buried the other warnings. The line names every category /
  subject it stands for, each quoted (`warn_quoted`, „…“ / “…”), joined by
  `Intl.ListFormat` ("„A“, „B“ und „C“"); "more than one group" lists the
  groups too, per category.
- `upload.ts` — reads files and words failures; dates, locations and
  degree files go through one `readJsonFile`, and the latter two refuse a
  file listing nothing (every list defaults to empty, so a dates file would
  otherwise pass as locations). `backwardEvents` names a dates file's events
  that end before they start: no week shows them, the upload warns and loads
  the file all the same (refusing it would refuse files, stored dates and
  backups that read today). `toastUploadError` = the settings' and the
  import's error toast (zod details capped at 5 +
  "n more"). Runs `z.config(de() | en())` once: zod/mini ships no locale, so
  messages read "Invalid input" wherever this module was not loaded; the
  primitives' own rules are worded here, by their message (`RULES`). Off the
  first load.
- `notes.ts` — the notes' read view (read on every start and keystroke, so
  in linear time only): lines, links (http(s) and `www.` only, trailing
  punctuation, quotes and unbalanced brackets cut off), `- [ ]` tasks, `# `
  headings and links to a Termin (`@[date time label]`, or `@[label]` for
  every Termin of a class, or hand-typed of part of a label, several days,
  `@[date+ …]` / `@[date- …]` from / up to a day, the words in any order
  (`mentionFields`: `days`, `from`, `until`, `time`), all hidden in the UI:
  `src/components/NOTES.md`; never for words; a stray `@[` before a link
  does not take it in), every piece with its offset in the text (links
  their end too); `toggleTask` changes the one box character;
  `insertLine` / `insertInline` / `typesMention` are the insert bar's and
  the picker's text edits. `notesFromFile` reads an uploaded notes file
  (UTF-8, line ends, limit).
- `mentions.ts` — links from the notes to a Termin. A link matches a block
  by date, start time, name, kinds and group (`labelReadings`: the words
  in any order, or from the end as the picker writes them, a name may hold
  spaces; either reading fitting is enough); room, professor and end are left
  out, so a room change keeps it; a link to every Termin matches by the
  parts its label gives (`fits`: kinds named among the class's, any case),
  any date or those in its span (`inSpan`);
  `isOne` tells a link to one Termin (one day and a time, nothing else)
  from the others, `isEvery` one without dates. `mentionResolver` gives a link's status
  (`ok` / `off` / `elsewhere` / `broken` with the links that work instead
  and whether a profile still has the class), one week of a
  profile's grid at a time (`weekEntries`, so days off and the lecture
  period count as in the grid; a link to several stands for its next one,
  `nextOf`, among the days it names alone, else in the picker's days).
  `followMentions` moves
  links along with an
  edit (`successorIndex`: the one subject that changed) and counts those a
  change lost. The picker's days (`pickerRange`), its rows (`seriesIn`,
  `pickerRows`), its classes'
  dates (`datesByLabel`), the links for what is picked (`pickedTokens`)
  and its query
  (`parseMentionQuery`: words, one date / "heute" / "morgen" / weekday /
  "kw46", dates without a year the nearest one). In the first load for the
  grid's marks (~5 KB gzip with notes.ts and the messages).
- `edit.ts` — subject editor form ↔ subject; the duplicate check, the origin
  switch and the time / date / slot rules (`parseTime`, `isIsoDate`,
  `endsAfterStart`, `REPEAT_TYPES`) live in primitives.
  Time chips: the university's six 90-minute blocks (08:00 … 17:30-19:00)
  always, plus slots the device's timetables use often (double blocks).
  A day's slots are listed by the clock; their stored order is the hash's.
  The draft keeps its weekly slot while it lists dates and the other way
  round, so switching the rhythm back and forth loses nothing.
- `groupToggle.ts` — what a group cell or a category's "all" icon switches,
  and the pick a partial group remembers while off (kept with its subjects,
  so an entry whose subject moved is dropped; App keeps it per profile and
  timetable; `keptFollowed` compares the profiles before and after every change,
  so it moves along with a rename in any tab: one name gone, one new. It is
  dropped once a class of the group is switched on by anything but the ruler,
  and with its profile or timetable; only their "Undo" brings it back).
- `library.ts` — the picker's rows. ONE ROW PER SOURCE, never merged
  (user decision): each catalog file, every profile's copy, uploads, new empty
  timetables. A profile row copies its timetable WITH its `enabled` flags and
  origin (`loadRow`) and shows its selection ("14 of 40 selected") so two
  copies of the same content are told apart; catalog rows, uploads and empties
  arrive all enabled. Picking a row blocks every row with the same hash, held
  rows claim first (a profile never holds the same content twice, user
  decision). The profile's own copies (`held`) only block, the dialog does
  not list them; a row identical to one is greyed out, unchecked, and says
  "Already in the profile". `folderOf`: the catalog folder a row is listed
  under, from the origin path, which starts below `timetables/`.
- `share.ts` — the link `/s/#v=1&t=<hash>.<bits>&t=…` in the fragment (never
  reaches a server), read and written with `ufo`, validated with zod. `/s/`
  only carries the "shared" link preview card (`src/NOTES.md`);
  `useStripSharedUrl` strips the URL back to the app root when the import
  dialog closes. Anything relative the
  app fetches must resolve against `appRoot()` (`catalog.ts`), not the page:
  on `/s/` the built-in `catalog/` would miss.
  `MAX_SHARE_LENGTH` 1500; four real-size timetables stay far below.
  `decodeShareInput` takes a link out of a message too: from its `#v=` (a
  hashtag may stand before it) to the first character no link holds (a
  space, a quote, the `]` of Markdown's `[link](link)`, also
  percent-encoded), punctuation cut off its end. An opened link is read the
  same way: the full stop may have been taken into it.
- `download.ts` — Blob URL downloads. The URL is revoked after 10s: revoking
  in the same task as `click()` cancels the download in Chromium when several
  files are saved in one go.
- `names.ts` — glue over the name rule in `primitives/name.ts` (every name a
  valid file name everywhere, unique regardless of case): `nameProblemText`
  words a typed name's problem (all four name inputs: profile rename/duplicate,
  new profile, link import, timetable rename refuse it); `cleanTimetableName` /
  `withCleanNames` repair names that arrive untyped (uploads, profile files,
  catalog files, a link's copies), applied in `upload.ts`, `finalNames` and
  again in `useProfiles` as the guard. Names stored before the rule are not
  rewritten in storage; `safeFilename` cleans them on download.
- `ics.ts` — ONE `.ics` per profile (user decision), calendar name = profile
  name, `SUMMARY` = "M1 (SU) · BEI3". Expanded single VEVENTs, never RRULE
  (`G1`/`U2` have no RRULE form); Europe/Berlin wall clock written as UTC
  instants, so no VTIMEZONE. Stable UIDs from profile + timetable +
  `getSubjectID` + date + start time, so re-importing an export updates events
  instead of duplicating them; the subject's full content is left out on
  purpose so a changed room or lecturer updates the event too. Same lecture
  twice → counter prefix. Renaming the profile or a timetable, or moving a
  start time, gives new UIDs. An export over the lecture period is stretched
  to every enabled listed date outside it that can be meant
  (`lectureExportRange`, `isClassDate`): the week
  view shows a block seminar in the lecture-free weeks, so the file holds it
  too; weekly classes stay inside the period. A weekly class on `other` (the
  university's "Block / n.V. / Samstag" column, no known weekday) has no date
  and never goes in; the export names those in a warning toast
  (`undatedClasses`) with the way in: give them dates in the editor.
- `uploader.ts` — `loadUpload()`: the lazy `@/lib/upload` import of the
  settings' uploads, `null` plus a toast when the chunk is gone after a deploy.
- `backup.ts` — the settings' backup: `zeiteisen-<date>.backup`, made from
  what the app holds, not from storage: after a refused write only the app has
  the change, and a backup is how the user keeps it (the error screen has no
  app state and reads storage). A restore
  writes storage (a refused write puts every key back as it was, as its raw
  text and a missing one missing: written anew they need more room than there
  was, so storage and the running page agree; nothing that comes back is
  removed first, what shrinks is written before what grows: another tab that
  reads a key as gone saves its defaults over the profiles) and reloads the page, because every hook read its
  state on the first render. A backup reading another catalog URL (or `ignore`)
  empties the catalog cache too, as the settings' switch does. From the write
  to the reload no catalog refresh lands (`setLeaving`, `refresh.ts`).
- `reset.ts` — the settings' "Delete data…": parts as key lists
  (`STORAGE_PARTS`), removed with `removeItem` rather than written empty, so it
  works on a full or broken storage. Dates go with their sources; the
  settings take the catalog cache along (like a restore on another URL). All
  five storage parts at once `clear()` the whole origin, leftovers of older
  shapes too, and with them the panels' widths and paraglide's language choice
  (`PARAGLIDE_LOCALE` lives in localStorage, there is no cookie): the language
  falls back to the browser's although no part names it. Kept on purpose: this is the way out
  of a broken storage, and sparing keys there is a risk (user decision). The
  caller reloads, like a restore. "Offline app files" (`deleteAppFiles`)
  unregisters the service worker and empties Cache Storage, so that reload
  fetches every file from the server; the worker precaches again on it. One
  another tab uses outlives that and would never be installed again: it is
  told which files it held and fetches them anew (`public/sw-refill.js`,
  imported into the generated worker by `vite.config.ts`).
  Everything ticked = a first visit.
  `resetAndReload` is the one way to do it, for the settings' dialog and
  the error screen alike; like a restore, it lets no catalog refresh land
  before the reload.
- `reload.ts` — `reloadNewest`: "Reload" of the update toast and the error
  screen. Lets a waiting new version take over first, also on a page no
  service worker controls (`src/NOTES.md`). `reloadLosesNothing` and
  `inputAtStake` ask the DOM what a reload nobody asked for would throw away;
  `reloadForMissingPart` is such a reload (`src/NOTES.md`).
  `reloadOnceNothingIsLost` asks once a second while one waits (another tab's
  language), never otherwise.
- `newVersion.ts` — `watchForNewVersion`: tells `UpdatePrompt` of every worker
  installed after the page's own (`src/NOTES.md`).
- `retired.ts` — keys no version reads any more, dropped on start
  (`main.tsx`): `tt.notesstrip.v1`, the desktop notes strip's height and
  folding, which the notes panel replaced with nothing to carry over (user
  decision). "Delete data…" still lists it with the settings, for a tab of an
  older version that wrote it again.
- `focus.ts` — `closingPopupMayMoveFocus`: a closing popup moves the focus only while it
  holds it or nothing does (`src/components/NOTES.md`, the details).
  `catchLostFocus`: what had the focus is gone with the action itself
  ("Unlock"); it leaves a focus that found its way. `focusAfterDialog`: what
  opened a dialog may be gone as that closes (a timetable's pen after a
  rename), and the dialog would then give the focus to whatever had it before;
  taken during the exit animation, the focus stays. Both scroll to it only by
  keyboard: after a press the list stays where it is.
- `persist.ts` — `navigator.storage.persist()` once per page load, after the
  first real write (not the load-time rewrite: Firefox prompts).
- `view.ts` — the app opens on Current week while what is left of the shown
  week (from today, on Sunday from the Monday ahead) reaches into the lecture
  period of the installed dates, General otherwise (user decision, not
  persisted): the Monday before a Wednesday start opens on its week already.
  Until the user picks a tab the view goes by the first dates there were,
  read for the day the app was opened: on a first visit they come from the
  catalog after the first render. Dates that change or go away later never
  switch it: the user may be leafing through the weeks.
  The shown week and the phone's day follow "now"; a week or day the user
  picks holds until the grid would move on by itself (`Picked.until`, so an
  app left open moves on as a fresh start would). Sunday already belongs to
  the week ahead (user decision): all Sunday the week view shows the next week
  (`openingWeek`; `calendarWeek` is the one holding today, which "This week"
  and today's mark go by) and the phone its Monday, so the week moves on at
  Sunday midnight and a week pick made on Sunday holds until Saturday. One
  looking back on Sunday only until Monday midnight, and in the week ending
  the phone shows Sunday's own list ("Other"). The phone's day turns to the
  next one at 19:00 (user decision), a day pick holds until the next 19:00,
  Saturday evening's until midnight (the day turns to the Monday ahead then);
  in a week the user picked, as long as that pick. Without a day pick such a
  week keeps the day the clock said as the user went there (`phoneDay`), so
  the day never moves there with the clock. A week pick takes the day pick along; it is held as
  its Monday's date, so a device changing its time zone stays in that week.
  The shown week is epoch ms, so what depends on it is not recomputed on every tick of
  `useNow`.
- `swipe.ts` — the grid's swipe as plain code: what counts (50px sideways,
  1.5 times the move up or down, its first move out of a press's 10px slop
  sideways: up or down was a scroll) and where a phone's goes (`swipeStep`,
  across the week's ends into the next or last week).
- `refresh.ts` — `useCatalog`'s scheduling as plain code: one refresh at a
  time, not again within a minute unless forced, a restart (mode or URL
  changed) makes the running one stale (`refreshScheduler`), `cancel` does
  so without starting one (right before a drop); `dropsCatalog` says which
  change drops the old catalog's cache and dates. `setLeaving`: a restore or
  "Delete data…" wrote storage and the reload is on its way; the old page runs
  on until the new one arrives, and a refresh finishing in between would put
  the old dates, sources and cache back over it.
- `profileState.ts` — `useProfiles`' state moves: load, another tab's write
  (keep this tab's active profile, follow a rename, else the first, else a
  fresh default), save, rename, delete, and what "Undo" brings back. A deleted
  class's compares the timetable by content: another tab's write makes every
  object new, also of timetables it left alone.
- `degrees.ts` / `ownDegrees.ts` — own degree file names follow the name
  rule: unique in any case; a name matching a catalog file in another case
  takes its spelling, so it really replaces it: on upload, and as the lookup
  tables are built (`inCatalogSpelling`) for one uploaded while the catalog was
  not there, unless the catalog lists its exact name too; what is stored
  stays. A subject finds its file in any case, the exact spelling first
  (`programIn`): without a catalog nothing else would bring an own `b-ei` and a
  class of `B-EI` together.
  Two modules so the settings' check stays out of the first load.
- `link.ts` — tree ↔ grid: a group cell's `indexes` meet a block's timetable
  name + index.
- `ohmtools/` — copies from the design (`src/components/ui/NOTES.md`),
  never edited here: `steps.ts` (the `compact`, `wide` and `short` variants
  as media queries for script, `useStep()`, `useMedia()`), `motion.ts`,
  `toast.ts` (sonner's `toast`, the one way to toast) and
  `bottom-bar-height.ts`.
- Motion, without a library (user: "animate the app", libraries allowed;
  none taken: `motion` & co. cost first load and a component per block, of
  which there are hundreds), the design's `motion.ts`. Three tools: View
  Transitions (`transition()`) where the layout changes — the wide sidebar
  opening, closing or switching (`panel`), a phone's panel page or the
  settings page coming and going (`forward` / `back`), the view tabs
  (`view-next` / `view-previous`, `Views`), their CSS in the design's
  stylesheet; the Web Animations API (`slideIn`, via `useSlideOnChange`)
  where only something new comes in — week, phone day, category view, week
  label; plain CSS for the rest (blocks, tabs, day bar, cells, folds,
  now-line). The panel's header is in the first load, so a page or sidebar
  never slides in empty; its body is the deferred chunk's, which has long
  arrived by the first click (`lazyDeferred` answers at once,
  `src/NOTES.md`). Missing browser support or `prefers-reduced-motion`: the
  change just happens. The compact sheet is never wrapped (it has its own
  animation), nor N for the notes (the focus must land at once).
- `ime.ts` — keys an input method takes (Enter to confirm, Esc to drop what
  it proposes) never reach the app, for every field at once and the design's
  pages too: handlers of fields need no check of their own. Told by
  `keyCode` 229, not `isComposing`: Safari ends the composition before that
  keydown, Android's keyboards may count every word as composing and their
  Enter is meant for the app.
- `launch.ts` / `debug.ts` — the "Debug info" (settings → About).
  `launch.ts` sits in the entry chunk (`startLaunchLog` first in `main.tsx`,
  keep it tiny): performance marks for the first render and the deferred
  chunk, every return from the background (hidden for how long, the next
  frame after it) and page errors, in memory only — no storage key, nothing
  outlives the page. `debug.ts` (deferred) builds the plain-text report on
  demand: navigation and paint timings, service worker and caches, storage
  sizes, counts of profiles, timetables and subjects. Never names, notes or
  file contents. A launch that felt slow while its numbers stay small was
  slow before the page existed (the system starting or waking the app).
  Because Safari reports no `workerStart`, the service worker reports its
  own side: `public/sw-launch.js` (imported into the generated worker by
  `vite.config.ts`, watches only) keeps when the worker started and when it
  saw the last navigations; `startLaunchLog` asks the controller once, right
  away, over a `MessageChannel`, and the report shows those times relative to
  the navigation start (negative: before it). Page request seen around 0: the
  page's clock covers the worker, so a wait not in the numbers was iOS
  starting the app. Seen seconds before 0: the page's clock started late, and
  the worker's created / script-ran times show where the wait went. Created
  hours before: the worker was still running, it cost nothing.
