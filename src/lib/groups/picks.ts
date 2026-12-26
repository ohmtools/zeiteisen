import type { Group } from "~/lib/model/groups";
import type { Entry } from "~/lib/model/profile";
import { groupKey, subjectKey } from "./keys";
import type { Kept } from "./memory";
import { shareOf, shareOfCategory, treeOf } from "./tree";

const isInGroup = (group: Group | undefined) => {
  const key = groupKey({ group });
  return ({ lesson }: Entry) => groupKey(lesson) === key;
};

/** A press on a group: off if a class of it is on, else on, whole or the part that is remembered */
export function pressed(entries: Kept[], group: Group | undefined): Kept[] {
  const isIn = isInGroup(group);
  const inGroup = entries.filter(isIn);
  const share = shareOf(inGroup.map(({ isOn }) => isOn));
  const isPart = inGroup.some(({ isRemembered }) => isRemembered);
  return entries.map((entry) => {
    if (!isIn(entry)) return entry;
    const { lesson, isOn, isRemembered = false } = entry;
    if (share === "none") return { lesson, isOn: isRemembered || !isPart };
    return share === "some" && isOn
      ? { lesson, isOn: false, isRemembered: true }
      : { lesson, isOn: false };
  });
}

/** A press on the button of a category: everything off, or on whatever group has nothing on */
export function pressedCategory(entries: Kept[], size: number): Kept[] {
  const category = treeOf(entries).find((one) => one.size === size);
  if (!category) return entries;
  const isAllOn = shareOfCategory(category) === "all";
  return category.cells
    .filter(({ share }) => isAllOn || share === "none")
    .reduce((now, { group }) => pressed(now, group), entries);
}

export const switched = (entries: Kept[], place: number, isOn: boolean) =>
  entries.map((entry, i) => (i === place ? { ...entry, isOn } : entry));

/**
 * Of a subject's groups this one alone. What is on in it stays so; if nothing is, it goes on whole. Its
 * classes without a group are for everybody.
 */
export function onlyIn(
  entries: Kept[],
  subject: string,
  group: Group | undefined,
): Kept[] {
  const isOf = ({ lesson }: Entry) =>
    lesson.group !== undefined && subjectKey(lesson) === subject;
  const isIn = isInGroup(group);
  const isOnInPart = entries.some(
    (entry) => entry.isOn && isOf(entry) && isIn(entry),
  );
  return entries.map((entry) =>
    isOf(entry)
      ? { ...entry, isOn: isIn(entry) && (entry.isOn || !isOnInPart) }
      : entry,
  );
}
