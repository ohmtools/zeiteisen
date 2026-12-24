# Zeiteisen — working notes

Client-only PWA to try out group combinations for a university timetable: static hosting, no backend, no
API calls; besides its own files it reads only the optional static catalog. Usage: `README.md`. Every
directory with its own logic has a `NOTES.md` (why, user decisions, invariants): read it before touching
code there and put what concerns more than one place there, not here.

## Domain

- A subject is taught in variations (`Kind`: `SU` lecture, `Pr` laboratory, `Ue` exercise, `Tu` tutorial,
  `S` seminar, `WF` elective), each split into classes and assigned to exactly one group category.
- Category _n_ is the whole student body in _n_ equal parts: group `n.i` covers slice `[(i-1)/n, i/n]`.
  Groups of two categories are compatible exactly when their slices overlap (`isOverlapping`).
- Any combination is allowed, tinkering is the point. `warnings` only warns: exactly one group per
  subject, at least one index of every category.

## Rules

- **Released.** A change after which the app no longer reads what is out there is breaking: localStorage
  (`tt.*.v1`), share link and backup (`v: 1`), `.profile` / `.timetable` / `.degree` / dates / locations
  files, the catalog index (`version: 1`). Ask the user about a migration first, every time.
- `src/lib/primitives/**`, code and `NOTES.md`: edit only with the user's permission, asked every time,
  listing what changes and why. It is the one source for types, schemas, overlap math, hashing, storage
  and catalog: import, never redefine.
- `src/lib/` is plain TypeScript without React; logic belongs there, with a test. oxlint enforces it.
- Validate every upload with its zod schemas; reject with a localized error.
- Timetables are never updated by themselves: updates come from the catalog and are offered per profile.
- Dates and notes never leave the device, except in its backup.
- Interface texts only through paraglide: `messages/de.json` and `messages/en.json`, `npm run messages`,
  import from `@/i18n`.
- The first load is the shell and the grid; everything else comes from `src/components/deferred.ts`.

## Design

What all projects share comes from [ohmtools/design](https://github.com/ohmtools/design), the rest is
decided here, in `DESIGN.md`. Read both before a visible change.

- Never edit the copies: `components.json`, `src/styles/ohmtools.css`, `src/components/ohmtools/`,
  `src/lib/ohmtools/`, `src/components/ui/`. Change the design, then
  `npx --yes github:ohmtools/design add <name>`; CI checks them.
- Build from its element groups (`AppShell`, `Views`, `Panel`, `Area`, `Popup`, `toast()`), not from
  single elements.
- Every step is one viewport tall: the page never scrolls, a region that scrolls is `relative`.
- The language follows the browser; its only switch is in the settings.
- No theme toggle (user decision).

## Checks

```sh
npm run fmt && npm run lint && npm test && npm run build && npm run test:e2e
npm run skill                     # after editing the primitives or skill/, commit the schemas
npm run catalog -- ./srv/catalog  # after editing it
```

`npm run test:e2e` runs the main flows (`e2e/`) in a browser against the build in `dist/`.

Every visible change in the browser, too: 360 and 400 px, 844 × 390, 834 × 1194 and 1440 px, German and
English, light and dark. How to: "Checking" in `src/components/NOTES.md`.

## Language and comments

Rules for every OhmTools repo: `CONVENTIONS.md` in ohmtools/design. In short:

- Documents for users are German first with an English version (`README.md`, `README.en.md`), changed
  in the same commit.
- Code, comments, tests and script output are English. Interface texts and names already in use outside
  the repo (storage keys, link parameters, file formats) are not affected.
- A remark about a piece of code is a comment at that code, not a line in `NOTES.md` or `CLAUDE.md`. Only
  what neither the code nor a test can say, in one or two lines.

## Working with agents

User decisions, in Ultracode, too:

- An agent solves its task, checks it itself and is done. No second agent checks it. One check of the
  whole comes at the end; what it finds becomes new tasks.
- Never give out the same work twice: sort the tasks by cause and file first.
- Look at the machine first (`nproc`, `free -g`): with a browser or a build, about one agent per core.
- Fix findings, small ones too, one commit each. "Braucht eine Entscheidung" is only for large things,
  real doubt and what breaks a rule of the user.
- Known, not to be solved now: browser checks take the most time, every agent scripts its own.
