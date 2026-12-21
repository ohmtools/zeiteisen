import { sameName } from "@/lib/primitives/name";
import type { OwnDegreeFile } from "@/lib/primitives/storage";

export function withOwnDegrees(
  held: readonly OwnDegreeFile[],
  added: readonly OwnDegreeFile[],
): OwnDegreeFile[] {
  return [...held.filter((own) => !added.some((file) => sameName(file.name, own.name))), ...added];
}
