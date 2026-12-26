import { afterEach, expect, it } from "vitest";

import { closeStorage } from "~/lib/device";

import { closeTabs, createServer, openTab, settled } from "./catalog.testing";

// Alone in its file: a storage that was closed stays so until the page loads anew.

afterEach(closeTabs);

it("a reading that ends while a restore waits for the reload writes nothing", async () => {
  localStorage.clear();
  const server = createServer({ "locations.json": { locations: [] } });
  openTab();
  await settled();
  server.serve({ "locations.json": { locations: [{ code: "KA" }] } });
  server.hold("locations.json");
  dispatchEvent(new Event("online"));
  await settled();

  localStorage.clear();
  localStorage.setItem("tt.notes.v1", '"restored"');
  closeStorage([]);
  await server.letGo();
  dispatchEvent(new Event("online"));
  await settled();
  expect({ ...localStorage }).toEqual({ "tt.notes.v1": '"restored"' });
});
