import type { SavedFile } from "~/lib/files/saved";
import { fileText } from "./file-text";

let asked: HTMLInputElement | undefined;

/**
 * Lets the user pick files and reads them. A file that cannot be read is empty, so whoever checks it refuses
 * it. Nothing follows where the user picks none.
 */
export function pickFiles(
  accept: string,
  { several = false } = {},
): Promise<SavedFile[]> {
  // A new one each time: the same file, corrected, may be picked again.
  asked?.remove();
  const input = document.createElement("input");
  asked = input;
  Object.assign(input, {
    type: "file",
    accept,
    multiple: several,
    hidden: true,
  });
  // Safari on iOS says nothing of one that is not in the document.
  document.body.append(input);
  return new Promise((picked) => {
    input.addEventListener("change", () => {
      input.remove();
      picked(
        Promise.all(
          [...input.files!].map(async (file) => ({
            name: file.name,
            text: await file.arrayBuffer().then(fileText, () => ""),
          })),
        ),
      );
    });
    input.click();
  });
}
