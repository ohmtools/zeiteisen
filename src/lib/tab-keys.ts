/**
 * What a key picks in a row of tabs: the arrows go round, Home and End to the ends. `null`: the key is left
 * to the browser.
 */
export function pickedByKey<T>(
  all: readonly T[],
  now: T,
  key: string,
): T | null {
  const place = all.indexOf(now);
  switch (key) {
    case "ArrowLeft":
      return all.at(place - 1)!;
    case "ArrowRight":
      return all[(place + 1) % all.length];
    case "Home":
      return all[0];
    case "End":
      return all.at(-1)!;
    default:
      return null;
  }
}
