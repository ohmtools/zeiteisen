import { Dynamic } from "@solidjs/web";
import { createEffect, Errored, onSettled, Show } from "solid-js";

import { Bar } from "~/components/grid/bar";
import { Grid } from "~/components/grid/grid";
import { Brand } from "~/components/header/brand";
import {
  LockButton,
  PanelButtons,
  SettingsButton,
} from "~/components/header/header-actions";
import { ProfileButton } from "~/components/header/profile-button";
import { AppShell } from "~/components/ohmtools/app-shell";
import { Crashed } from "~/components/start/crashed";
import { keepEarlyKey } from "~/components/start/early-key";
import { followLinks } from "~/components/start/follow-links";
import { PanelRoom } from "~/components/start/panel-room";
import { Welcome } from "~/components/welcome/welcome";
import { watch } from "~/lib/debug/watched";
import { readText, storeText } from "~/lib/device";
import { followColorScheme } from "~/lib/ohmtools/color-scheme";
import { late } from "~/lib/ohmtools/late";
import { createStep } from "~/lib/ohmtools/steps";
import { toast } from "~/lib/ohmtools/toasts";
import { mark } from "~/lib/start/marks";
import { RETIRED_KEY } from "~/lib/storage";
import header from "~/lib/texts/header.json";
import start from "~/lib/texts/start.json";
import { AppContext, createApp } from "~/state/app";
import { language, textsOf } from "~/state/language";
import { missed } from "~/state/missed";

import "./App.css";

const text = textsOf(header);
const startText = textsOf(start);
const later = late(() => import("./Later"));

mark("ran");
watch();
followColorScheme();

export default function App() {
  createEffect(language, (language) => {
    document.documentElement.lang = language;
  });
  onSettled(() => {
    if (readText(RETIRED_KEY) !== null) storeText(RETIRED_KEY, null);
    document.title = text("appName");
    requestAnimationFrame(() => mark("drawn"));
  });
  createEffect(
    () => ({ missed: missed(), message: startText("partNotLoaded") }),
    ({ missed, message }, before) => {
      if (missed?.isAskedFor && missed !== before?.missed) toast.error(message);
    },
  );
  return (
    <Errored
      fallback={(error) => {
        console.error(error());
        return <Crashed />;
      }}
    >
      <Frame />
    </Errored>
  );
}

function Frame() {
  const app = createApp();
  const { isFirstVisit } = app;
  const step = createStep();
  const isLinkRead = followLinks(app);
  keepEarlyKey(app);
  return (
    <AppContext value={app}>
      <Show when={isLinkRead()}>
        <AppShell
          locale={language()}
          title={text("appName")}
          brand={
            <>
              <Brand isAlone={isFirstVisit()} />
              <Show when={!isFirstVisit()}>
                <div class="mx-2 h-6 w-px shrink-0 bg-border narrow:hidden short:hidden" />
                <ProfileButton />
                <Show when={step() !== "narrow"}>
                  <LockButton />
                </Show>
              </Show>
            </>
          }
          actions={
            <>
              <Show when={!isFirstVisit()}>
                <PanelButtons />
              </Show>
              <SettingsButton />
            </>
          }
        >
          <Show when={!isFirstVisit()} fallback={<Welcome />}>
            <Bar />
            <Grid />
          </Show>
          <PanelRoom />
          <Dynamic component={later()?.default} />
        </AppShell>
      </Show>
    </AppContext>
  );
}
