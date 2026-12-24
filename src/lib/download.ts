import { cleanName } from "@/lib/primitives/name";
import { getTimetableFile, type Timetable } from "@/lib/primitives/timetable";

// `application/octet-stream`: for JSON some browsers append `.json` to the app's own
// extensions.
export function downloadText(
  filename: string,
  text: string,
  type = "application/octet-stream",
): void {
  const url = URL.createObjectURL(new Blob([text], { type }));
  const link = document.createElement("a");
  link.href = url;
  link.download = filename;
  link.click();
  // Revoking in this task cancels the download in Chromium when several files are
  // saved in one go.
  setTimeout(() => URL.revokeObjectURL(url), 10_000);
}

export function dayStamp(now: Date): string {
  return [now.getFullYear(), now.getMonth() + 1, now.getDate()]
    .map((part) => String(part).padStart(2, "0"))
    .join("-");
}

// A name stored before there was a rule for names may be no file name.
export function safeFilename(name: string): string {
  return cleanName(name, "profile");
}

export function downloadTimetable(timetable: Timetable): void {
  downloadText(
    `${safeFilename(timetable.name)}.timetable`,
    JSON.stringify(getTimetableFile(timetable), null, 2),
  );
}
