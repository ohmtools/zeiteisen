import { addressOf } from "./addresses";

const PATIENCE = 15_000;
/** Of the service worker, which gives the copy it has kept after 5 s, while the file is still on its way */
const ANSWERS = 3;

/** The JSON of a file as it is on the server now; `undefined`: it did not come. */
export async function requested(
  path: string,
  catalog: string,
  signal = AbortSignal.timeout(PATIENCE),
): Promise<unknown> {
  try {
    const response = await fetch(addressOf(path, catalog), {
      // Asks the server whether what the browser holds is still right
      cache: "no-cache",
      signal,
    });
    return response.ok ? await response.json() : undefined;
  } catch {
    return undefined;
  }
}

/** A file that `read` accepts only if it is the one that the index lists: an old copy is asked for again. */
export async function requestedAs<T>(
  path: string,
  catalog: string,
  read: (json: unknown) => T | undefined,
): Promise<T | undefined> {
  const signal = AbortSignal.timeout(PATIENCE);
  for (let answer = 0; answer < ANSWERS; answer++) {
    const json = await requested(path, catalog, signal);
    const found = read(json);
    if (found !== undefined || json === undefined) return found;
  }
}
