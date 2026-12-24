# scripts — notes

- The scripts load the primitives' TypeScript through `jiti`, without the `@/`
  alias and without `npm run messages` first: primitives import only relative
  paths and npm packages. So the schemas, a timetable's `hash` in the catalog
  index and the rule for names are the app's own code.
- `npm run catalog-remote` (`package.json`) indexes `./catalog` here and sends it
  by tar over ssh into `$ZEITEISEN_CATALOG_DIR`, the container's catalog volume,
  unpacked as `$ZEITEISEN_CATALOG_USER` in whose home it lies: no JavaScript
  runtime on the server (user decision). The server's details stay out of the
  public repository, in the gitignored `.env.local`; one that is missing stops it
  before anything is indexed.
- `skill/zeiteisen-generator/` is also the plugin `zeiteisen` of the marketplace
  `ohmtools/claude-plugins`, which installs the folder straight from git. So the
  schemas that `npm run skill` writes there are committed (CI fails when
  `npm run build` changes anything in `skill/`), and moving the folder breaks the
  plugin. Claude.ai refuses a plugin without the manifest
  (`.claude-plugin/plugin.json`).
