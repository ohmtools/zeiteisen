import type { IncomingMessage, ServerResponse } from "node:http";
import { expect, test } from "vitest";

import { devCatalogPlugin } from "./dev-catalog";

type Handler = (
  request: Pick<IncomingMessage, "url">,
  response: Partial<ServerResponse>,
) => Promise<void>;

/** The status with which the development server answers for an address below `/catalog` */
async function statusOf(url: string) {
  let handler: Handler | undefined;
  const { configureServer } = devCatalogPlugin();
  (configureServer as unknown as (server: object) => void)({
    config: { root: import.meta.dirname },
    middlewares: { use: (_: string, it: Handler) => (handler = it) },
  });
  const response = { statusCode: 200, setHeader: () => {}, end: () => {} };
  await handler!({ url }, response as unknown as Partial<ServerResponse>);
  return response.statusCode;
}

test("no address below the catalog ends the development server", async () => {
  expect(await statusOf("/index.json")).toBe(404);
  const status = await statusOf("/100%.json");
  expect(status).toBeGreaterThanOrEqual(400);
  expect(status).toBeLessThan(500);
});
