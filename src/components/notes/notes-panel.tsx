import { Panel } from "~/components/ohmtools/panel";
import { NOTES_WIDTH_KEY } from "~/lib/storage";
import header from "~/lib/texts/header.json";
import { useApp } from "~/state/app";
import { textsOf } from "~/state/language";
import { useLater } from "~/state/later";

const text = textsOf(header);

/** Stand-in until *notes* writes it */
export function NotesPanel() {
  const { panels } = useApp().open;
  const { notes } = useLater();
  return (
    <Panel
      {...panels.panel("notes")}
      title={text("notes")}
      storageKey={NOTES_WIDTH_KEY}
      width={{ min: 300, max: 640 }}
    >
      <p class="p-4 whitespace-pre-wrap">{notes.text()}</p>
    </Panel>
  );
}
