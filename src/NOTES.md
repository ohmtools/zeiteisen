# Notes

For whoever changes the app. What neither the code nor a test says by itself.

## Where things are

- `lib/`: what the app knows and works out, without Solid. `model/` is what is
  stored and sent, `storage.ts` the keys, `storage-first.ts` those of them that
  the first picture needs, `device.ts` the storage itself,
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
the first picture imports is in it whole, also what only a late part uses: that
stands in a file of its own, as in `lib/storage.ts` and `grid/lit-blocks.ts`.
So, in everything that `App.tsx` reaches without `import()`:

- No `createStore`, `createProjection`, `reconcile`, `createOptimisticStore`:
  one use brings 12 kB. Lists are signals that are replaced (`lib/shared.ts`
  keeps what is the same).
- Nothing of `components/ui/` and no `~/lib/utils`: the UI SDK, cva and
  tailwind-merge weigh 13 to 40 kB. `components/first/` has buttons and icons
  in the same look; tests compare them with the design's.
- No `~/lib/ohmtools/toasts`: with UI SDK behind it, it weighs 4 kB, and what
  shows a toast is late anyway. `state/missed.ts` asks for it when it has
  something to say, `state/undo-holds-rest.ts` comes with `Later.tsx`.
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
until the file is there. If the server has another version by now, the page is
loaded anew, at most once a minute and only while nothing is lost by it
(`state/at-rest.ts`).

What a press opened and what does not come must not open by itself long after:
`hideMissed` (`components/late-popup.tsx`) closes it and says so, and the next
press asks again. `LatePopup` does so for its own part, `hideFrameless` for the
part of the design that draws a popup: a kind of popup that is not a dialog has
to stand in its table `FRAMES`. Whoever shows something late in another way
calls `hideMissed` himself, as the settings do. What a press may have asked for
elsewhere is said by `App.tsx`, only the first time that it is missed; as long
as `Later.tsx` itself is missing, it takes back all that a press can ask for:
popup, settings, panels.

`loadAnew()` is defined by the page itself (`head-script.ts`), so that it is
there when nothing else came. It lets a version that waits in first: a mere
reload would start the broken one again. Who changes that script has to change
its hash in `static-web-server.toml`; a test says which.

`PanelRoom` keeps the panel's room until the panel is there: nothing of the
first picture moves.

A popup that was closed still moves out: it shows what it showed, and a second
press does nothing. What it computes from the user's data goes through
`whileOpen` (`components/closing.ts`), and a dialog of one form is a
`FormDialog`, which sees to the rest.

## Stored values

`state/stored.ts` is the only way to the storage of the user's data. What the
browser refuses holds in the tab and is stored later, together with what belongs
to it. While something is only in the tab, the page never loads itself anew,
not even after data was deleted.
Each key has one `createStored`: two in one tab do not hear of each other.

## The service worker

`worker/worker.ts`; `vite/app-files.ts` builds it after the app and writes the
list of files into it.

- A new version is fetched whole and waits. Nothing takes over by itself.
- No worker takes over while the one before still answers something. So the new
  one, let in, tells it, and that gives up the catalog's answers that have not
  begun a second later (what is kept stands in).
- Two caches for each version: one holds what the first picture needs, so that a
  start opens a small one.
- No static routes (`addRoutes`): on an iPhone with Safari 27.2 such a start
  took the page from the server and not from the cache, so it may fail
  offline.
- `page()` is the one place that decides where the answer to a page of the app
  comes from. Whatever else lies on its server opens as itself (`elsewhere()`).
- A catalog of one's own may lie at any address. The worker knows its files by
  how the app asks for them: `cache: "no-cache"`, and nothing else asks so.
- A catalog on this computer is asked by the page itself and not
  kept: Chrome asks for leave to reach it, but only when a page wants to.
- Kept of a catalog is only what it said itself: no error, no page (that is a
  login before the server). For both, what is kept stands in; a 404 is passed
  on, the file is gone.
- The files of older versions stay until no tab runs them any more.
- Files are kept as the server answered: Chromium keeps a script compiled only
  in the server's own answer, 130 ms at each start with a CPU four times slower.
  Only where `Vary` names the origin the answer is made anew without it: the
  page asks for its script and fonts with an `Origin` and would never find them.
- The names of its caches hold `-precache-` and end with the scope: the worker
  of version 2.3 clears them away if it ever comes back, and another copy of the
  app below the same address (`BASE_PATH`) leaves them alone.
- `/sw.js` never changes its address, or installed apps stay on their version
  for ever.

How the last starts went is in the debug info (`lib/start/last-starts.ts`).
