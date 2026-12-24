# Primitives — notes

ONLY EDIT FILES IN THIS DIRECTORY WITH EXPLICIT PERMISSION.

The domain model and core logic. Pure: no React, no UI strings — warnings, diffs
and failures return data, the app words them. Nothing reads or writes outside
`storage.ts` and `catalog.ts`, and both take their store / fetcher as a parameter
so tests run without a browser. Here stands what several files rely on; the rest
is a comment at its code.

## Invariants

- Names are the addresses: profile names are unique on the device, timetable names
  within one profile, regardless of case and Unicode form (`sameName`). One the user
  types that is taken is refused; one that arrives from a file or a source becomes
  "Name 2" (`uniqueName`), never "{source}: {name}". Of two "Plan" / "plan" in
  storage loading keeps the first, a backup is refused (user decision).
- A profile owns full copies of its timetables; nothing is shared or referenced
  between profiles.
- Content identity is `Subjects.hash()`: links, refusals (`rejected`) and catalogs
  hold it. A timetable entry's `hash` in `index.json` MUST be it
  (`scripts/catalog-index.mjs` computes it with this very code), so a timetable is
  matched without a download.
- Optional keys are left out, never `undefined`: `sameSubject` and the hash go by the
  serialized form.
- Zod mirrors of everything read from outside sit at the bottom of the file owning
  the type, `zod/mini` only (bundle size). `z.toJSONSchema` drops every `refine` (a
  slot ends after its start, the lecture period, a group within its category): the AI
  skill's `validate.py` checks them by hand.

## Decisions

- Timetables are never updated by themselves, and updates come from the catalog only
  (`catalogUpdate`, by hash).
- No semesters: week counting comes from the calendar alone, never from
  `SemesterDates` or today. Two counts (user decision): the ISO week for G/U, the
  university's own for G1/G2/U1/U2.
- Building links and full names live only in the catalog or the user's own file, never
  in the app.
- Origin paths are relative to `timetables/` and lead all the way to the file:
  timetables may be sorted into any subdirectories there (user requirement).

## Storage

- Keys are `.v1` and released: a change that no longer reads the stored shape is
  breaking, and whether it gets a migration (and a new version) is the user's call,
  asked every time (`CLAUDE.md`).
- What does not parse reads as empty, one profile at a time; reads never throw, a
  refused write returns `false`. `parseBackupFile` is STRICT instead: one broken
  profile, a repeated name or a bad field refuses the whole file, because a restore
  replaces everything.
- Own files: `tt.locations.v1` is used INSTEAD of the catalog's; a file in
  `tt.degrees.v1` replaces the catalog file of the same name (user decision), never
  merged. A subject names its degree file by the bare name in `degreeProgram`, `B-EI`
  for `degrees/B-EI.degree` (user decision); without it, or with the file not on the
  device, it shows its code only. `CatalogSources` carries no flag for them, as present
  means own; dates need `datesManual`, because one key holds catalog and own dates.
- The user's notes are never shared: no link, no profile file, only this device and its
  backup.
