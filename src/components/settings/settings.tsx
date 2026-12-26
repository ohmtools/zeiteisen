import { Info } from "@lucide/solid";

import { Area } from "~/components/ohmtools/area";
import header from "~/lib/texts/header.json";
import { useApp } from "~/state/app";
import { textsOf } from "~/state/language";

const text = textsOf(header);

/** Stand-in until *data* writes it */
export function Settings() {
  const { settings } = useApp().open;
  return (
    <Area
      {...settings.area}
      title={text("settings")}
      sections={[
        {
          value: "about",
          icon: Info,
          label: "Zeiteisen",
          content: () => <p />,
        },
      ]}
    />
  );
}
