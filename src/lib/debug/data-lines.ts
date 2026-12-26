import type { Backup } from "~/lib/files/backup";
import type { Catalog } from "~/lib/model/catalog";

/** What the app holds, in numbers: no names and no notes of the user's. `address`: of a catalog of the user's own */
export function dataLines(
  { profiles, active, catalogMode }: Backup,
  { index, files }: Catalog,
  address: string | null,
): string[] {
  const open = profiles.find(({ name }) => name === active) ?? profiles[0];
  const entries = open?.timetables.flatMap(({ entries }) => entries) ?? [];
  const counts = [
    `${open?.timetables.length ?? 0} timetables`,
    `${entries.length} subjects`,
    `${entries.filter(({ isOn }) => isOn).length} enabled`,
    ...(open?.isLocked ? ["locked"] : []),
  ];
  const kept = [
    index
      ? `${index.files.length} files listed, generated ${index.generated ?? "-"}`
      : "no index",
    `${Object.keys(files).length} files kept`,
  ];
  return [
    `profiles: ${profiles.length}`,
    `active profile: ${counts.join(", ")}`,
    `catalog: ${catalogMode}, ${address ?? "built-in URL"}`,
    `catalog on this device: ${kept.join(", ")}`,
  ];
}
