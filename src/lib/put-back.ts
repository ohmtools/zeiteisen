interface Named {
  name: string;
}
const namesOf = (named: Named[]) => named.map(({ name }) => name);

/** The names among which something was deleted, the last first, by what they are the names of */
const orders = new Map<string, string[][]>();

/** Before something of them is deleted. `of`: which list it is */
export const noteOrder = (of: string, named: Named[]) =>
  orders.set(of, [namesOf(named), ...(orders.get(of) ?? [])]);

/**
 * With `one` where it stood `before`: behind all that stood before it, also those that were deleted earlier and
 * are back by now.
 */
export function putBack<T extends Named>(
  of: string,
  now: T[],
  one: T,
  before: T[],
): T[] {
  const known = [namesOf(before), ...(orders.get(of) ?? [])];
  const isBefore = ({ name }: T) => {
    const both = known.find(
      (names) => names.includes(name) && names.includes(one.name),
    );
    return !!both && both.indexOf(name) < both.indexOf(one.name);
  };
  return now.toSpliced(now.findLastIndex(isBefore) + 1, 0, one);
}
