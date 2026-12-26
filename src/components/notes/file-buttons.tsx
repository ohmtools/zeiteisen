import { Download, Upload } from "@lucide/solid";

import { IconButton } from "~/components/ohmtools/icon-button";
import { saveFile } from "~/lib/export/save-file";
import { readTextFile } from "~/lib/notes/file";
import { MOST } from "~/lib/notes/insert";
import { toast } from "~/lib/ohmtools/toasts";
import model from "~/lib/texts/model.json";
import notes from "~/lib/texts/notes.json";
import { textsOf } from "~/state/language";
import { useLater } from "~/state/later";
import { written } from "~/state/notes";

const text = textsOf(notes);
const sayModel = textsOf(model);

/** Of the panel's header: the notes as a text file, out and in */
export function FileButtons() {
  const { notes } = useLater();
  let input!: HTMLInputElement;

  const save = () =>
    saveFile(
      {
        name: text("fileName", { date: notes.today() }),
        text: notes.text(),
      },
      "text/plain;charset=utf-8",
    );
  async function take(file: File) {
    const refuse = (reason: string) => toast.error(`${file.name}: ${reason}`);
    let bytes;
    try {
      bytes = await file.arrayBuffer();
    } catch {
      return refuse(sayModel("fileUnreadable"));
    }
    const read = readTextFile(bytes);
    if ("text" in read) notes.replace(read.text, file.name);
    else if (read.refused === "encoding") refuse(text("notATextFile"));
    else refuse(text("fileTooLong", { max: written(MOST) }));
  }
  return (
    <>
      <IconButton
        variant="ghost"
        name={text("uploadNotes")}
        onClick={() => input.click()}
      >
        <Upload />
      </IconButton>
      <IconButton
        variant="ghost"
        name={text("downloadNotes")}
        aria-disabled={notes.text() ? undefined : "true"}
        onClick={save}
      >
        <Download />
      </IconButton>
      <input
        ref={(element) => (input = element)}
        type="file"
        accept=".txt,text/plain"
        hidden
        onChange={({ currentTarget }) => {
          const [file] = currentTarget.files!;
          // Else the same file, corrected, is no change the next time.
          currentTarget.value = "";
          if (file) void take(file);
        }}
      />
    </>
  );
}
