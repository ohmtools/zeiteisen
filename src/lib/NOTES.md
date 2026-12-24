# src/lib — notes

App glue over `src/lib/primitives/`: words, wires and render-prepares what the
primitives compute. Pure, no React. Never defines a domain type or
re-implements primitive logic.

- Names (`names.ts` over the rule in `primitives/name.ts`: every name a valid file
  name everywhere, unique regardless of case): a typed one with a problem is
  refused at its field (`nameProblemText`); one that arrives untyped (uploads,
  profile files, catalog files, a link's copies) is repaired as it is read and once
  more as it is added (`addedState`, `withCleanName`), as the guard. Names stored before the rule are not
  rewritten.
- The "Debug info" (settings, "About"; `launch.ts` collects, `debug.ts` words it)
  tells what a slow start was, on the user's own device. Small numbers for a launch
  that felt slow: the wait was before the page existed. The service worker's times
  are relative to the navigation start (negative: before it):
  - it saw the page request around 0: the page's clock covers the worker, a wait
    not in the numbers was iOS starting the app;
  - seconds before 0: the page's clock started late, and when the worker was created
    and its script ran show where the wait went;
  - created hours before: the worker was still running, it cost nothing.
