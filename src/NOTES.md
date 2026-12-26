# Notes

For whoever changes the app. What neither the code nor a test says by itself.

## Where things are

- `lib/`: what the app knows and works out, without Solid. `model/` is what is
  stored and sent, `storage.ts` the keys, `device.ts` the storage itself,
  `texts/` every text of the interface: `common.json` what several parts say.
- `state/`: signals over it, one file for each thing. `app.ts` puts them
  together; components get them with `useApp()`.
- `components/`: one folder for each part of the screen, beside them what
  several use. `ohmtools/`, `ui/`, `lib/ohmtools/` and `styles/` are copies of
  the design.
- `../worker/` is the service worker, `../vite/` what the build adds.

## The first load

The first picture waits for the page and the few files that it names: one
script, one style sheet, two fonts. `vite/first-load.test.ts` holds the script
below 66 kB (gzip) and lists its heaviest parts when it is more. A module that
the first picture imports is in it whole, also what only a late part uses. So,
in everything that `App.tsx` reaches without `import()`:

- No `createStore`, `createProjection`, `reconcile`, `createOptimisticStore`:
  one use brings 12 kB. Lists are signals that are replaced (`lib/shared.ts`
  keeps what is the same).
- Nothing of `components/ui/` and no `~/lib/utils`: the UI SDK, cva and
  tailwind-merge weigh 13 to 40 kB. `components/first/` has buttons and icons
  in the same look; tests compare them with the design's.
- No icon of `@lucide/solid`: 7 kB for ten of them, and several signals each.
- No `Temporal.…` at the top of a module: in browsers without it, it would run
  before the polyfill. `head-script.ts` says what goes once all have it.
- No top-level `await`: it splits the script into eleven.
- What has many classes and stands there often gets them as one text: Solid adds
  a list class by class.

`App.tsx` stores nothing: a start that wrote what it read would undo what
another tab stored in between.

## Late parts

`Later.tsx` comes with the first frame, everything heavy by `late(() =>
import(…))` in the part that shows it. `late` asks again every other second
until the file is there. If a press asked for it, `App.tsx` says so in a toast,
and `LatePopup` closes what it cannot show (`state/missed.ts`). If the server
has another version by now, the page is loaded anew, at most once a minute and
only while nothing is lost by it (`state/at-rest.ts`).

`PanelRoom` keeps the panel's room until the panel is there: nothing of the
first picture moves.

## Stored values

`state/stored.ts` is the only way to the storage of the user's data. What the
browser refuses holds in the tab and is stored later, together with what belongs
to it. While something is only in the tab, the page never loads itself anew.
Each key has one `createStored`: two in one tab do not hear of each other.

## The service worker

`worker/worker.ts`; `vite/app-files.ts` builds it after the app and writes the
list of files into it.

- A new version is fetched whole and waits. Nothing takes over by itself.
- Two caches for each version: one holds what the first picture needs, so that a
  start opens a small one.
- No static routes (`addRoutes`): on an iPhone with Safari 27.2 such a start
  took the page from the server and not from the cache, so it may fail
  offline.
- `page()` is the one place that decides where the answer to a page comes from.
- The files of older versions stay until no tab runs them any more.
- Files are kept as the server answered: Chromium keeps a script compiled only
  in the server's own answer, 130 ms at each start with a CPU four times slower.
  Only where `Vary` names the origin the answer is made anew without it: the
  page asks for its script and fonts with an `Origin` and would never find them.
- The names of its caches hold `-precache-` and the scope: the worker of version
  2.3 clears them away if it ever comes back.
- `/sw.js` never changes its address, or installed apps stay on their version
  for ever.

How the last starts went is in the debug info (`lib/start/last-starts.ts`).
