# src/hooks — notes

Hooks own state; everything else reads it through props. Every read and write
goes through primitives `storage.ts`.

- Every hook that owns a key re-reads it when ANOTHER tab writes it
  (`useStorageSync`): otherwise a second open tab's next write throws away what
  the first saved (a restored backup too). All settings and data are synced (user
  decision); the language too, by a reload as soon as that loses nothing
  (`followLocaleOfOtherTabs`). Only `useInstallHint`'s one-time flag is left out:
  it is read once, as the page starts.
- A tab that takes a change over does not act on it again: what the change brought
  along (the drop of the old catalog) was written by the tab it came from, and
  arrives the same way.
- What the user set and the browser refused to store lives in this tab alone. It
  stays there until the reload, or until another tab writes that very key: a hook
  with several keys syncs each on its own. Every hook tells `setUnsaved`
  (`@/lib/reload`), so no reload the user did not ask for takes it away.
- **Timetables are never auto-updated**, unlike locations, degree files and dates:
  the catalog only offers, on the user's click.
