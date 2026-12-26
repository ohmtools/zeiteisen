import type { SavedFile } from "~/lib/files/saved";

/** As a download. The type of what the app reads itself: with one of JSON some browsers append `.json`. */
export function saveFile(
  { name, text }: SavedFile,
  type = "application/octet-stream",
) {
  const link = document.createElement("a");
  link.href = URL.createObjectURL(new Blob([text], { type }));
  link.download = name;
  link.click();
  // Chromium drops a download whose address is gone, when several files are saved at once.
  setTimeout(() => URL.revokeObjectURL(link.href), 60_000);
}
