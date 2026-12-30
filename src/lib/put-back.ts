/** With `one`, which stood in `before`, in front of what stood behind it there; without that at the same number */
export function putBack<T extends { name: string }>(
  now: T[],
  one: T,
  before: T[],
): T[] {
  const place = before.indexOf(one);
  const behind = before.slice(place + 1).map(({ name }) => name);
  const at = now.findIndex(({ name }) => behind.includes(name));
  return now.toSpliced(at < 0 ? place : at, 0, one);
}
