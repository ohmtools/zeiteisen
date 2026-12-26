import { readFile } from "node:fs/promises";
import path from "node:path";
import type { Plugin } from "vite";

/** While developing, `srv/catalog/` is at `/catalog/`, as on the server. */
export const devCatalogPlugin = (): Plugin => ({
  name: "dev-catalog",
  configureServer({ config, middlewares }) {
    const folder = path.join(config.root, "srv/catalog/");
    middlewares.use("/catalog", async (request, response) => {
      try {
        const { pathname } = new URL(request.url!, "http://localhost");
        const file = path.join(folder, decodeURIComponent(pathname));
        if (!file.startsWith(folder)) throw new Error("outside");
        const text = await readFile(file);
        response.setHeader("Content-Type", "application/json");
        response.end(text);
      } catch {
        response.statusCode = 404;
        response.end();
      }
    });
  },
});
