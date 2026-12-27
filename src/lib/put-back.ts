interface Named {
  name: string;
}

/** Something that was deleted; `at`: how many of those that are there stand before it */
interface Gone {
  one: Named;
  at: number;
}
/** By the list they are gone from, in the order they stood. Places, not names: what is there can get another name. */
const lists = new Map<string, Gone[]>();
const goneFrom = (of: string) => lists.get(of) ?? [];

function left(of: string, one: Named, at: number) {
  const gone = goneFrom(of);
  const before = gone.filter((other) => other.at <= at);
  const behind = gone.filter((other) => other.at > at);
  lists.set(of, [
    ...before,
    { one, at },
    ...behind.map((other) => ({ ...other, at: other.at - 1 })),
  ]);
}

/** `place`: its own among the gone, if it was one of them */
function came(of: string, at: number, place: number) {
  const isBehind = (other: Gone, i: number) =>
    place < 0 ? other.at > at : i > place;
  lists.set(
    of,
    goneFrom(of)
      .map((other, i) =>
        isBehind(other, i) ? { ...other, at: other.at + 1 } : other,
      )
      .filter((_, i) => i !== place),
  );
}

/** To call when something was deleted from the list `of`, and with what another tab made of it. */
export function followList(of: string, before: Named[], now: Named[]) {
  const newIn = (these: Named[], others: Named[]) =>
    these.filter((one) => !others.some(({ name }) => name === one.name));
  const gone = newIn(before, now);
  const added = newIn(now, before);
  const isRenamed =
    gone.length === 1 &&
    added.length === 1 &&
    before.indexOf(gone[0]) === now.indexOf(added[0]);
  if (isRenamed) return;
  gone.forEach((one, i) => left(of, one, before.indexOf(one) - i));
  for (const one of added) {
    const at = now.indexOf(one);
    const place = goneFrom(of).findLastIndex(
      (other) => other.one.name === one.name && other.at === at,
    );
    came(of, at, place);
  }
}

/** What a list is the list of has another name. */
export function renameList(from: string, to: string) {
  const gone = lists.get(from);
  lists.delete(from);
  if (gone) lists.set(to, gone);
  else lists.delete(to);
}

/** With `one` where it stood when it was deleted from `before` */
export function putBack<T extends Named>(
  of: string,
  now: T[],
  one: T,
  before: T[],
): T[] {
  const gone = goneFrom(of);
  const place = gone.findLastIndex((other) => other.one === one);
  const at = Math.min(gone[place]?.at ?? before.indexOf(one), now.length);
  came(of, at, place);
  return now.toSpliced(at, 0, one);
}
