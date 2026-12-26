const isParts = (value: unknown): value is Record<string, unknown> =>
  typeof value === "object" && value !== null;

/** `after`, but with every part of `before` that is equal, so that nothing is drawn again for it */
export function shared<T>(before: T, after: T): T {
  if (!isParts(before) || !isParts(after)) return after;
  const keys = Object.keys(after);
  const isList = Array.isArray(before) && Array.isArray(after);
  // What was added or taken away in the middle of a list moves the rest of it.
  const moved = isList ? before.length - after.length : 0;
  const parts = keys.map((key) => {
    const part = shared(before[key], after[key]);
    return moved === 0 || part === before[key]
      ? part
      : shared(before[Number(key) + moved], after[key]);
  });
  const isSame =
    Array.isArray(before) === Array.isArray(after) &&
    keys.length === Object.keys(before).length &&
    keys.every((key, i) => key in before && parts[i] === before[key]);
  if (isSame) return before;
  return (
    isList ? parts : Object.fromEntries(keys.map((key, i) => [key, parts[i]]))
  ) as T;
}
