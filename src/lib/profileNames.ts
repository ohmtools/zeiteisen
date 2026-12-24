import { m } from "@/i18n";
import { nameProblemText } from "@/lib/names";
import { normalizeName } from "@/lib/primitives/name";
import { nameTaken, type Profile } from "@/lib/primitives/profile";

export function checkProfileName(
  typed: string,
  profiles: readonly Profile[],
): { name: string; problem: string | null; valid: boolean } {
  const name = normalizeName(typed);
  const problem = nameTaken(profiles, name) ? m.profile_name_taken() : nameProblemText(name);
  return { name, problem, valid: name !== "" && problem === null };
}
