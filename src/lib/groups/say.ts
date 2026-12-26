import type { Say } from "~/lib/language";
import type texts from "~/lib/texts/groups.json";

export type SayGroups = Say<typeof texts>;
