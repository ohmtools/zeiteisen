# scripts — notes

- `scripts/json-schema.mjs` turn the primitives' zod mirrors
  (`subjectsFileSchema`, `semesterDatesSchema`, `locationsSchema`,
  `degreeSchema`, `catalogIndexSchema`, zod/mini) into classic `z.toJSONSchema`
  (`io: "input"`, works across the shared core); `jiti` load the TypeScript
  directly. Primitives import only relative paths, zod and ohash, so no alias
  and no `npm run messages` first. `schema:timetable` = a plain `Subject[]`.
- `scripts/catalog-index.mjs` (`npm run catalog -- <dir>`) walk
  `locations.json`, `dates.json` (ONE file, like locations), `degrees/*.degree`
  (FLAT: a subdirectory of `degrees/` is the one hard error — nothing is
  written, exit 1 — since a subject names its degree file by its bare name),
  `timetables/**/*.{json,timetable}` (subdirectories allowed; `.timetable` is
  the app's own download, dropped in as is) and write `<dir>/index.json`: per
  file `path`, `kind`, 8-char `hash` and file mtime as `modified` (ISO, the
  "last changed" the picker dialog show), nothing else — a timetable is named
  after its file. A timetable's hash is `subjectsHash` of its zod-parsed
  subjects, loaded from `src/lib/primitives/subject.ts` through jiti, so it is
  exactly what the app match and re-check against; every other file get
  `shortHash` of its parsed JSON. Missing subdirectory (normal: a catalog may
  serve only some kinds), unreadable file or directory at any depth (only
  itself, everything beside it is indexed), a file with another extension, a
  symlink to a file or a whole directory (never
  followed: `catalog-remote` copies it as a link, and the server refuses a
  target outside its root) and a timetable that fail the schema are skipped
  with a `skipped …` line on stderr, not fatal. `locations.json`, `dates.json` and the degree files are checked
  against their schemas (`meta.ts`, through jiti) and warned about, never
  refused: a file not matching the format, an empty list of locations or
  subjects (what a misspelled key reads as), a timetable subject whose
  `degreeProgram` names no `degrees/<name>.degree` (or a skipped or broken
  one, said so), and one
  whose code (or the part before its last slash, with something after it, like
  `splitVariant`) is not in that file. Files are never merged, so a code in
  several files is fine. The index is still written. Every path segment is
  checked against `nameProblem` (`src/lib/primitives/name.ts`, through jiti) and
  a timetable whose file name the app would clean gets the name it will show;
  warnings, never refusals. Re-run after every catalog change — hash is what
  invalidate client cache. `--stdout` print instead of write. Args go through
  `node:util` `parseArgs` (strict: unknown flag or not exactly one dir is an
  error, `-h` usage). `npm run catalog-remote` run it locally on `./catalog`
  and tar that over ssh (`ssh "$ZEITEISEN_SSH"`, e.g. `ssh://root@host:2222`)
  into `$ZEITEISEN_CATALOG_DIR` (relative to the home of
  `$ZEITEISEN_CATALOG_USER`, as `~user/dir` expanded by the server's shell), the
  container's catalog volume, unpacked as that user (all three sourced from the gitignored
  `.env.local`; one unset stops it before indexing: the server's details stay
  out of the public repo; user decision: no JavaScript runtime on the server;
  overwrite, never delete). `modified` is the local mtime, which tar keeps on the server.
- `scripts/schemas.mjs` hold the `schemas` map and `z.toJSONSchema` options,
  shared by `json-schema.mjs` and `skill.mjs`, so both write the same bytes.
- `scripts/skill.mjs` (`npm run skill`, part of `npm run build`) write the four
  `skill/zeiteisen-generator/<kind>/schema.json` (timetable, dates, locations,
  degree; identical to `npm run schema:<kind>`), then zip
  `skill/zeiteisen-generator/` with `fflate` to `public/zeiteisen-generator.zip`
  (git-ignored, precached by the PWA). One top-level `zeiteisen-generator/`
  folder in the zip, as Claude's skill upload expects; dotfiles and
  `__pycache__` skipped; a fixed entry date, so an unchanged skill gives the
  same zip. Optional positional = other output path; `parseArgs` strict, `-h`.
  The skill's own texts live in `skill/`; edit them there and re-run.
  The schemas are committed, because the `ohmtools/claude-plugins`
  marketplace installs the skill folder straight from git as the plugin
  `zeiteisen`; CI fails when `npm run build` changes anything in `skill/`.
  It names this path: moving the folder breaks the plugin. The plugin's
  manifest `skill/zeiteisen-generator/.claude-plugin/plugin.json` (Claude.ai
  refuses the plugin without it) stays out of the zip as a dotfile.
- `scripts/app-icons.mjs` (`node scripts/app-icons.mjs`, by hand after a
  logo change) renders the app icons, all committed, as the OhmTools design
  asks (its `specs/icons.md`: one glyph, each platform's own ground).
  `public/logo.svg` is the glyph without a backdrop; from it come
  `apple-touch-icon.png` 180×180 on the gradient of Apple's dark icons
  (full-bleed: iOS rounds corners itself and paints transparency black;
  `index.html` links it, iOS never reads the manifest's icons),
  `icon-maskable-512.png` on the dark Material surface `#1f1f1f`
  (full-bleed, Android crops to its own shape; without it, the icon shrinks
  onto a white plate) and `icon-monochrome-512.png` (one colour with its
  alpha, for Android's themed icons). `icon-192.png` / `icon-512.png`, the
  manifest's `any` icons, are `public/favicon.svg`: the glyph cropped, with
  a black halo so the white ink shows on light tab strips and taskbars. The
  watch stays inside the maskable safe zone (circle of 40% radius) as drawn:
  check that after a logo change. The service worker skips the PNGs and
  `logo.svg` (read once, at install). The logo (user decisions 2026-12-17):
  the pocket watch as a line that ends in a red terminal, its crown, lit
  from above with a soft shadow; the blocks white, blue and orange. The
  header draws its own copy (`AppLogo`), its ink the text colour.
- `scripts/og/card.mjs` (`node scripts/og/card.mjs`, by hand) write the link
  preview cards and the GitHub images from one template (the OhmTools
  design's link preview: `public/logo.svg`, a mini Mo–Fr grid with blocks
  coloured by kind, Geist, the app's font, from `node_modules`), each as an
  SVG next to the script, and render them with `web-shot`, all committed:
  - `og` / `og-share` to `public/og.png` / `public/og-share.png`, 1200×630,
    OLED black, German. PNG because WhatsApp refuses SVG; keep each under
    300 KB (WhatsApp's limit).
  - `social-preview` is the og card on GitHub's 1280×640 (the 1200×630 card
    centred, the ground and the red bar full width, the repository under the
    tagline), rendered to `scripts/og/social-preview.png`, not served: it is
    uploaded by hand in the repository settings (Social preview).
  - `banner-dark` / `banner-light` are the header of `README.md` (German),
    `banner-dark.en` / `banner-light.en` that of `README.en.md`, 1280×400
    drawn at twice the size, one per colour scheme (`<picture>`), each a card
    with rounded corners.
- `.github/workflows/release.yml` (what it does: `README.md`, "Deployment"):
  a version with a hyphen (`1.3.0-rc.1`, set by hand in `package.json`) is a
  pre-release without a `latest` image. `current` raises one that is out
  already to the next pre-release (`-rc.2`), never to the finished version:
  that takes an explicit `patch` (user decision, 2026-12-22). If the push of
  version and tag fails because `main` has moved on, start the release again.
- `scripts/bump-version.mjs`, run by `.githooks/pre-commit` (`npm install`
  points `core.hooksPath` there through `prepare` → `npm run hooks`): bumps
  the patch version in `package.json` and `package-lock.json` on every commit
  whose staged `package.json` version is not above HEAD's, so the version
  `Brand` shows tells deploys apart (user decision). It counts on from the
  highest `major.minor.patch` in the history, not from HEAD's: a clean
  `git revert` runs no pre-commit hook and brings the old version back, and
  the commit after it must not give a number out twice. A commit with nothing
  staged is left alone unless it says `--allow-empty`: git refuses it after the hook,
  and the bump would stay behind in the index. A merge without conflicts and
  any merge made on GitHub run no pre-commit hook and keep the version (a
  `pre-merge-commit` hook comes too late, the merge's tree is written by
  then); the release workflow raises a version that is out already. A version
  raised by hand is kept, and the lockfile is synced to it. One lowered by hand
  looks like a revert (`git revert -n`, `--continue`) and is raised as well:
  versions only go up. Pre-release versions are never compared, a change from
  or to one is kept. The staged and
  working copies are rewritten separately (the index blob via
  `update-index --cacheinfo`), so unstaged edits stay unstaged. `--amend`
  (read from the parent `git commit` process: `/proc`, else `ps`) compares
  against `HEAD~1`, or every amend would bump again. `git commit <paths>`
  commits from a temporary `next-index-*.lock`; `index.lock`, the real index
  afterwards, gets the bump too, or the index ends up a version behind HEAD.
  The first commit, `SKIP_VERSION_BUMP=1` and `--no-verify` skip it; a
  version that is not `major.minor.patch` is warned about and left alone.
