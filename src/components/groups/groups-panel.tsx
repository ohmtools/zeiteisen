import { Panel } from "~/components/ohmtools/panel";
import { GROUPS_WIDTH_KEY } from "~/lib/storage";
import header from "~/lib/texts/header.json";
import { useApp } from "~/state/app";
import { textsOf } from "~/state/language";

const text = textsOf(header);

/** Stand-in until *groups* writes it */
export function GroupsPanel() {
  const { panels } = useApp().open;
  return (
    <Panel
      {...panels.panel("groups")}
      title={text("groups")}
      storageKey={GROUPS_WIDTH_KEY}
      width={{ min: 300, max: 560 }}
    >
      <p />
    </Panel>
  );
}
