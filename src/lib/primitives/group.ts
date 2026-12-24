import * as z from "zod/mini";
export type GroupCategory = number;
export type GroupIndex = number;

export type Group = {
  category: GroupCategory;
  index: GroupIndex;
};

export type GroupName = string;

export function groupName(g: Group): GroupName {
  return g.category + "." + g.index;
}

// Two digits, as the university writes them; without a migration (user decision). The tree draws
// every group of a category, and one from a typo ("50000000.1") hung it on every start.
export const MAX_CATEGORY = 99;

export function parseGroupName(name: GroupName): Group | null {
  const match = /^(\d+)\.(\d+)$/.exec(name);
  if (!match) return null;

  const category = Number(match[1]);
  const index = Number(match[2]);
  if (index < 1 || index > category || category > MAX_CATEGORY) return null;

  return { category, index };
}

export function isOverlapping(groups: Group[]): [boolean, string] {
  const sorted = [...groups].sort((a, b) => a.category - b.category);

  let spanStart = 0.0;
  let spanEnd = 1.0;

  for (const group of sorted) {
    const { category, index } = group;
    const start = (index - 1) / category;
    if (start >= spanEnd) {
      return [false, groupName(group)];
    }
    if (start > spanStart) {
      spanStart = start;
    }

    const end = index / category;
    if (end <= spanStart) {
      return [false, groupName(group)];
    }
    if (end < spanEnd) {
      spanEnd = end;
    }
  }

  return [true, ""];
}

export const groupSchema = z
  .object({
    category: z.int().check(z.positive(), z.maximum(MAX_CATEGORY)),
    index: z.int().check(z.positive()),
  })
  .check(z.refine((g) => g.index <= g.category, { message: "group index exceeds its category" }));
