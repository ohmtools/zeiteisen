# Primitives — notes

ONLY EDIT FILES IN THIS DIRECTORY WITH EXPLICIT PERMISSION.

The domain model and core logic. Pure: no React, no UI strings — warnings,
diffs and failures return data, the app words them. Nothing reads or writes
outside `storage.ts` and `catalog.ts`, and both take their store / fetcher as a
parameter so tests run without a browser.

## Invariants

- Profile names are unique on the device, timetable names unique within one
  profile; names are the addresses. A name the user types that is taken is
  refused; a name that arrives from a file or a source becomes "Name 2"
  (`uniqueName`, which cuts a long name's end so the number still fits the
  byte limit), never "{source}: {name}".
- Names become file names (`.profile`, `.timetable`, `.ics`) and back, so
  every name is a valid file name on Windows, Linux, Android and iOS (user
  decision, `name.ts`). Windows/FAT set the rule: no `< > : " / \ | ? *` or
  control characters, no trailing dot or space, no `CON`/`NUL`/`COM1`…
  or `CONIN$`/`CONOUT$` (with any extension; the latter two added later,
  user decision, no migration), at most 245 UTF-8 bytes (255 minus
  ".timetable"); a long name is cut between characters as a reader sees
  them (`Intl.Segmenter`), never inside an emoji or a flag.
  "Unique" ignores case and Unicode form (`sameName`: NFC, lower case), as
  those file systems do; typed names are stored NFC (`normalizeName`).
  `nameProblem` checks (typed names are refused), `cleanName` repairs
  minimally (names from files, the catalog, links; a valid one stays as is).
  Loading and backups treat "Plan" / "plan" as a repeated name (user
  decision): loading keeps the first, a backup is refused.
- A profile owns full copies of its timetables; nothing is shared or
  referenced between profiles. `Timetable` = name + `Subjects<{ enabled }>` +
  `origin` + `rejected`.
- Content identity = `Subjects.hash()` (ohash of the canonical subject list),
  every hash cut to 8 characters (`shortHash`): a device holds at most a few
  hundred subjects. Recomputed on every call on purpose, no caching.
  `subject.test.ts` pins one hash so an ohash upgrade that changes `serialize`
  fails a test. `serialize` writes a text as `'…'` without escaping, so an
  apostrophe right before `,`, `]` or `}` could pass for its end (`X',note:'n`
  without a note hashed like `X` with note `n`): the schema refuses exactly
  that in every free text of a subject (name, note, degree program, room,
  lecturer; `breaksHash`, a regex so the JSON schema keeps it). User
  decision, without migration: never seen in real data; "O'Neill" and
  "don't" stay fine. Changing the hash instead would break every link,
  catalog and `rejected`.
- `SubjectID` (`name:kinds:group`) is not unique (BEI3 lists `ELK1:SU:2.1`
  twice): a subject is addressed by its index into its `Subjects`.
- Optional keys are left out, never `undefined` (`sameSubject` compares the
  serialized form). `repeatSchema` stores `dates` sorted and deduplicated, so
  the same dates in another order hash the same.
- A group's category is at most `MAX_CATEGORY` (99, two digits as the
  university writes them; user decision, a bound in the schema without
  migration): the tree draws every group of a category, and one from a typo
  or a broken file ("50000000.1") hung it on every start.
- Every slot (weekly or dated) ends after it starts; the schema refuses
  anything else (reported on `endTime`). A dates file's lecture period ends
  on or after its start (reported on `lectureEnd`): inverted, the week view
  would hide every weekly class while the export read it as no dates. Like
  the group rule these are zod `refine`s, which `z.toJSONSchema` drops: the
  AI skill's `validate.py` checks them by hand.
- Zod mirrors of everything read from outside sit at the bottom of the file
  owning the type, `zod/mini` only (bundle size). `scripts/json-schema.mjs`
  still runs classic `z.toJSONSchema` on them (shared core).

## Decisions

- Timetables are never updated by themselves, and updates come from the
  catalog only (`catalogUpdate`, by hash). Accepting keeps the name and the
  `enabled` state of subjects that stay (an empty note counts as none, as in
  the update dialog; the hash still tells them apart); new ones arrive
  enabled. A refusal is
  stored in `rejected` for good; a later, different version is offered again.
- What an update changes (`diffSubjects`, the update dialog): subjects
  compared in every field first, identical ones paired one to one; of the
  rest, a removed and an added subject with the same `SubjectID` are one
  `changed` class with the `fields` that differ (day, time, room, lecturer,
  rhythm, dates, note, on request, degree program) — only where that pair is
  unique on both sides (user decision): the ID names a class, not an entry
  (BEI3 lists ELK1:SU:2.1 twice), so ambiguous ones stay removed and added.
- Any user edit of subjects (`withEditedSubjects`) makes a catalog timetable
  `local` and clears `rejected`: edited content is the user's own.
- A local upload is named after its file without `.timetable` and stays `local`
  even when its hash matches a catalog file.
- The share link carries no names and no version (`SharedTimetable[]`: hash +
  `enabled` bits in canonical order, bits left out when all are enabled). The
  envelope and `v: 1` belong to the app (`src/lib/share.ts`). No compression.
  A received timetable takes the name of its FIRST source (a local copy before
  the catalog, no other is tried); the profile name is asked from the user.
- The profile file is a plain array of timetables without `rejected`, no
  profile name (the file's name is it), no `locked`.
- No semesters: week counting comes from the calendar alone, never from
  `SemesterDates` or today. Two counts (user decision): G/U (even/odd) follow
  the ISO-8601 calendar week (`isoWeek`; ISO week 53 and the following week 1
  are both odd). G1/G2/U1/U2 follow the university's own count
  (`semesterWeek`, `cycleCode`): a week belongs to the semester of the last
  01.10. / 15.03. on or before its Sunday (`semesterBegin`), a week containing
  a begin is already week 1 of the new semester, weeks 1/2/3/4 are
  U1/G1/U2/G2. An export across a begin switches the four-week rhythm there.
  The UI shows the ISO week and the cycle code, never the university's week
  number (user decision).
- `Repeat` is a union on `type` (not `kind`, which means SU/Pr): weekly
  rhythms carry `day` + one slot, `I` carries dated slots (the university's
  `N` is `I` with one date). Codes are bare strings, no named constants (user
  decision). Weekdays of dates are derived, never stored; weekends land in
  `other`.
- `meetingsInWeek` is THE filter for the week view and the export: listed
  dates win over `noLectures` and the lecture period.
- `classesOf` and unused `Subjects` methods stay (user decision).

## Storage (`storage.ts`)

- Keys are `.v1` and released: a change that no longer reads the stored
  shape is breaking, and whether it gets a migration (and a new version) is
  the user's call, asked every time (`CLAUDE.md`). Anything that does not
  parse reads as empty. Reads never throw; a refused write returns `false`.
- Profiles parse one at a time: a broken one is dropped alone, a repeated name
  keeps the first.
- Backup (`loadBackup` / `getBackupFile` / `parseBackupFile` / `saveBackup`) =
  every key except the catalog cache (the catalog hands it out again), the
  panel widths (`tt.width.*.v1`) and the iOS hint (both about this device
  only): profiles in their stored shape incl.
  `locked` and `rejected`, active profile, dates, own locations and
  degree files, sources, catalog mode and URL, notes. Fields an older file
  lacks (own files, mode, URL, notes) restore as their defaults. The
  language stays with the browser. `parseBackupFile` is STRICT, unlike the
  loaders: one broken profile, a repeated profile or timetable name or a bad
  field refuses the whole file, because a restore replaces everything.
- `tt.locations.v1` = the user's own locations file, used INSTEAD of the
  catalog's; `null` or missing = the catalog's. `tt.degrees.v1` = the
  user's own degree files (each subject a `SubjectInformation`: name,
  sws, lp, code, description, test; `parseDegree` keeps the whole entry)
  (`OwnDegreeFile[]`, unique names, upload order). Each is stored under the
  name the user gives it on upload (the file name without `.degree`, a
  `nameProblem`-valid name). An own file REPLACES the catalog file of that
  name (user decision). Files are never merged: a subject names its file in
  `Subject.degreeProgram` — the bare file name, `B-EI` for
  `degrees/B-EI.degree` (`degreeProgramOf`), never a path and never with the
  extension (user decision); without it, or with the file not on the device,
  it shows its code only. Present = "own", so `CatalogSources` carries no flag
  for them (dates need `datesManual` because one key holds catalog and own
  dates alike).
- `tt.catalogmode.v1` = `CatalogMode` (`catalog.ts`), default `auto`:
  `ignore` reads nothing and uses none of the catalog's data, `freeze` reads
  the index but keeps what the device has (`refreshCache` / `datesToInstall`
  get `mode === "auto"`). `tt.catalogurl.v1` = the user's catalog base URL,
  absolute http(s) only, `null` = the built-in one. `saveDates(null)` removes
  the dates (the app drops catalog-installed ones on `ignore` and on another
  URL).
- `tt.notes.v1` = the user's notes, one plain string, `""` = none. Never
  shared: no link, no profile file; only this device and its backup.
  `MAX_NOTES_LENGTH` (1,000,000 characters, user decision) is what the app
  lets the user type; reading never checks it, so longer stored notes still
  load.
- `tt.notesstrip.v1` = retired: the desktop notes strip's height and
  folding, gone with the redesign. Only its key (`NOTES_STRIP_KEY`) stays,
  for `@/lib/retired` (dropped on start) and "Delete data…" (settings).
- `tt.ioshint.v1` = the one-time "add to home screen" hint was shown.

## Lookup tables (`overrides.ts`)

`Overrides` = the locations and degree files as lookup tables, built by
`overridesOf` from the cached catalog files (stale copies included: an older
copy beats no names and no links) and the user's own files, which replace the
catalog's as described under Storage. Every lookup (`subjectInfoOf`,
`buildingLinks`, the app's `subjectName`, the editor's code suggestions) takes
its table as an ARGUMENT, never module state: the React Compiler caches a
lookup by its arguments, so a table it cannot see left old names and links on
screen. A code with a variant ("TEG/B", `splitVariant`) is looked up whole
first (keys like "CSEC1/1" hold a slash), then by the part in front of the
last slash; nothing on either side of the slash = no variant. Building links
and full names live only in the catalog or the user's own file, never in the
app.

## Catalog (`catalog.ts`)

A timetable entry's `hash` in `index.json` MUST be `Subjects.hash()` of its
content (`scripts/catalog-index.mjs` computes it with this very code), so a
timetable is matched without a download; `Catalog.subjects` re-checks the
hash on every load (a pick, a link, an accepted update), so a stale index
hands out nothing rather than other content. The small files are kept under
the hash of what they hold (`shortHash`, as the generator writes it): one
that is not what the index lists (an index newer than its files, an edge
cache's stale copy) is still used, but counts as stale and is asked for
again, instead of being kept under the new hash for good; catalog dates are
installed only when they are what the index lists (`isEntryContent`).
`httpFetcher` gives each request `FETCH_TIMEOUT_MS` (15 s, body included),
then reads it as missing: a stalled connection must not hold the one running
refresh or a dialog's download; `refreshCache` asks for the small files at
once, so a stall costs one timeout, not one per file. Each name of a path is
encoded (`#`, `%` in a file name). An index entry the app cannot read (a
kind of a later version) is left out alone (`parseCatalogIndex`), not the
whole catalog.
Origin paths are relative to `timetables/` and lead all the way to the file:
timetables may be sorted into any subdirectories there (`semester/`,
`custom/`, …; user requirement). `degrees/` is flat (user
decision): `*.degree` right in it, the index generator refuses a
subdirectory; an entry in one or without `.degree` is ignored
(`degreeProgramOf` = `null`). `index.json` is `version: 1`; installed clients
reject any other version (`z.literal(1)`) and treat the catalog as missing,
so a bump is a breaking change: ask the user first, like a migration.
