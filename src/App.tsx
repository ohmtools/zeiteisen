import { AppShell } from "~/components/ohmtools/app-shell";
import { followColorScheme } from "~/lib/ohmtools/color-scheme";

import "./App.css";

followColorScheme();

export default function App() {
  return (
    <AppShell locale="de" title="Zeiteisen" brand="Zeiteisen">
      <p>Zeiteisen</p>
    </AppShell>
  );
}
