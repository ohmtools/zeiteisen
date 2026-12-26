/** Group `category.index` is one of `category` equal parts of all students. */
export interface Group {
  category: number;
  index: number;
}

export const MOST_GROUPS = 99;

export const writtenGroup = ({ category, index }: Group) =>
  `${category}.${index}`;

export function readGroup(text: string): Group | undefined {
  const [, category, index] = /^(\d+)\.(\d+)$/.exec(text)?.map(Number) ?? [];
  return category <= MOST_GROUPS && index >= 1 && index <= category
    ? { category, index }
    : undefined;
}

/** The first group that nobody of all the ones before it can be in, going from few parts to many */
export function misfitting(groups: Group[]): Group | undefined {
  // Which part of all students is left. Equal fractions divide to equal numbers.
  let [from, to] = [0, 1];
  return groups
    .toSorted((a, b) => a.category - b.category)
    .find(({ category, index }) => {
      from = Math.max(from, (index - 1) / category);
      to = Math.min(to, index / category);
      return from >= to;
    });
}
