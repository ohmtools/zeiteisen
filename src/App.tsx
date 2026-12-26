import { Dynamic } from "@solidjs/web";
import { createEffect, Show } from "solid-js";

import { Bar } from "~/components/grid/bar";
import { Grid } from "~/components/grid/grid";
import { Brand } from "~/components/header/brand";
import {
  HeaderActions,
  LockButton,
} from "~/components/header/header-actions";
import { ProfileButton } from "~/components/header/profile-button";
import { AppShell } from "~/components/ohmtools/app-shell";
import { followColorScheme } from "~/lib/ohmtools/color-scheme";
import { late } from "~/lib/ohmtools/late";
import { createStep } from "~/lib/ohmtools/steps";
import header from "~/lib/texts/header.json";
import { AppContext, createApp } from "~/state/app";
import { language, textsOf } from "~/state/language";

import "./App.css";

const text = textsOf(header);
const later = late(() => import("./Later"));

followColorScheme();

export default function App() {
  const app = createApp();
  const step = createStep();
  createEffect(language, (language) => {
    document.documentElement.lang = language;
  });
  return (
    <AppContext value={app}>
      <AppShell
        locale={language()}
        title={text("appName")}
        brand={
          <>
            <Brand isAlone={false} />
            <div class="mx-2 h-6 w-px shrink-0 bg-border narrow:hidden short:hidden" />
            <ProfileButton />
            <Show when={step() !== "narrow"}>
              <LockButton />
            </Show>
          </>
        }
        actions={<HeaderActions />}
      >
        <Bar />
        <Grid />
        <Dynamic component={later()?.default} />
      </AppShell>
    </AppContext>
  );
}
