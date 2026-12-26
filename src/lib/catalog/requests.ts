import { addressOf } from "./addresses";

const PATIENCE = 15_000;

/** The JSON of a file as it is on the server now; `undefined`: it did not come. */
export async function requested(
  path: string,
  catalog: string,
): Promise<unknown> {
  try {
    const response = await fetch(addressOf(path, catalog), {
      // Asks the server whether what the browser holds is still right
      cache: "no-cache",
      signal: AbortSignal.timeout(PATIENCE),
    });
    return response.ok ? await response.json() : undefined;
  } catch {
    return undefined;
  }
}
