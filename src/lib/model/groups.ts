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
