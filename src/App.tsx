import { Dynamic } from "@solidjs/web";
import {
  createEffect,
  createMemo,
  Errored,
  onSettled,
  Show,
  untrack,
} from "solid-js";

import { callOff } from "~/components/call-off";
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
import { followLinks, linkIn } from "~/components/start/follow-links";
import { PanelRoom } from "~/components/start/panel-room";
import { Welcome } from "~/components/welcome/welcome";
import { watch } from "~/lib/debug/watched";
import { readText, storeText } from "~/lib/device";
import { followColorScheme } from "~/lib/ohmtools/color-scheme";
import { late } from "~/lib/ohmtools/late";
import { createStep } from "~/lib/ohmtools/steps";
import { mark } from "~/lib/start/marks";
import { RETIRED_KEY } from "~/lib/storage-first";
import header from "~/lib/texts/header.json";
import { AppContext, createApp } from "~/state/app";
import { language, textsOf } from "~/state/language";
import { GRACE, missed, PATIENCE, sayMissed } from "~/state/missed";

import "./App.css";

const text = textsOf(header);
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
  /** Before `Later` is there it is the one thing that is missing. */
  const takeBack = () => {
    if (!linkIn(untrack(app.open.popup))) app.open.hide();
    app.open.settings.hide();
    // On a wide screen a panel only fills the room that it already has.
    if (untrack(step) !== "wide") app.open.panels.hideAll();
  };
  const isPopupAsked = () => {
    const popup = app.open.popup();
    return !app.later() && popup !== undefined && !linkIn(popup);
  };
  // Not a panel: the press on its own button would close it and open it again.
  callOff(isPopupAsked, app.open.hide);
  const isAsking = createMemo(() => {
    const isPanel = step() !== "wide" && app.open.panels.open().length > 0;
    return (
      isPopupAsked() || (!app.later() && (isPanel || app.open.settings.open()))
    );
  });
  createEffect(isAsking, (isAsking) => {
    if (!isAsking) return;
    const waiting = setTimeout(() => {
      takeBack();
      sayMissed(0);
    }, PATIENCE);
    return () => clearTimeout(waiting);
  });
  createEffect(missed, (miss) => {
    // Of the first load a press may ask for anything as long as nothing else is there. The popups speak for themselves.
    if (miss?.isPressed && (miss.isNew || !untrack(app.later))) {
      setTimeout(() => {
        if (!untrack(app.later)) takeBack();
      }, GRACE);
      sayMissed();
    }
  });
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
