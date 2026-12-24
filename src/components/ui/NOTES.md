# src/components/ui — notes

Copies from [ohmtools/design](https://github.com/ohmtools/design), like
`src/components/ohmtools/`, `src/lib/ohmtools/` and `src/styles/ohmtools.css`:
**never edit them here** (nor format them, `.prettierignore`), `CLAUDE.md` says how
to change them. The hand-edits to shadcn's components, their reasons and how to add
a component the design does not have are its `shadcn/NOTES.md`.

For the app's own components that use them:

- Style `base-vega` (user decision, from `base-sera`): Base UI, not Radix.
  Composition is `render={<Button />}`, not `asChild`. `Tabs` and `ToggleGroup`
  values are `unknown` / `string[]`: narrow them with a type guard (see
  `ViewSwitch.tsx`), no casts.
- Buttons are ghost unless they are the main action (user decision). No uppercase text
  (user decision), also in a component added from shadcn.
- Wide content in a grid of one column needs `minmax(0,1fr)` (`grid-cols-1`), or it
  widens the page on a phone.
- `.oxlintrc.json` leaves `ohmtools/` out and turns off
  `react/only-export-components` here: shadcn's files export their `cva` variants.
