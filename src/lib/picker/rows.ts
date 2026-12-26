import type { SayGroups } from "~/lib/groups/say";
import type { Language } from "~/lib/ohmtools/language";
import type { Choice } from "./choices";

export interface Section {
  /** None: what was added in the dialog */
  heading: string | undefined;
  choices: Choice[];
}

function headingOf(choice: Choice, say: SayGroups) {
  if (choice.kind === "profile") return say("fromOtherProfiles");
  if (choice.kind !== "catalog") return;
  const { folder } = choice;
  return folder ? say("sourceCatalogFolder", { folder }) : say("sourceCatalog");
}

export function sectionsOf(choices: Choice[], say: SayGroups): Section[] {
  const sections: Section[] = [];
  for (const choice of choices) {
    const heading = headingOf(choice, say);
    const last = sections.at(-1);
    if (last && last.heading === heading) last.choices.push(choice);
    else sections.push({ heading, choices: [choice] });
  }
  return sections;
}

function sourceOf(choice: Choice, say: SayGroups, language: Language) {
  switch (choice.kind) {
    case "empty":
      return [say("sourceEmpty")];
    case "file":
      return [say("sourceUpload")];
    case "catalog": {
      const { modified } = choice.offer.file;
      const date =
        modified &&
        new Intl.DateTimeFormat(language, { dateStyle: "medium" }).format(
          new Date(modified),
        );
      return [
        say("sourceCatalog"),
        ...(date ? [say("changedOn", { date })] : []),
      ];
    }
    case "profile": {
      const { entries } = choice.timetable;
      return [
        say("sourceProfile", { name: choice.profile }),
        say("pickedOf", {
          enabled: entries.filter(({ isOn }) => isOn).length,
          total: entries.length,
        }),
      ];
    }
  }
}

/** Below its name. `name`: what it will be called, once it is picked */
export const statusOf = (
  choice: Choice,
  {
    isHeld,
    name = choice.name,
  }: { isHeld: boolean; name?: string | undefined },
  say: SayGroups,
  language: Language,
) =>
  isHeld
    ? say("alreadyInProfile")
    : [
        ...sourceOf(choice, say, language),
        ...(name === choice.name ? [] : [say("addedAs", { name })]),
      ].join(" · ");
