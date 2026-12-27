import { Dynamic } from "@solidjs/web";

import { FirstButton } from "~/components/first/buttons";
import { late } from "~/lib/ohmtools/late";
import start from "~/lib/texts/start.json";
import { textsOf } from "~/state/language";
import { hasUnstored } from "~/state/stored";

const text = textsOf(start);
const tools = late(() => import("./crash-tools"));

/** In place of an app that broke: nothing here needs its state to work. */
export const Crashed = () => (
  <main class="flex min-h-dvh items-center justify-center p-4">
    <div class="flex w-full max-w-sm flex-col items-center gap-4 text-center">
      <h1 class="text-base font-semibold">{text("crashedTitle")}</h1>
      <p class="text-sm text-muted-foreground">
        {text("partNotLoaded")}{" "}
        {text(hasUnstored() ? "dataUnstored" : "dataSafe")}
      </p>
      <FirstButton look="default" onClick={loadAnew}>
        {text("reload")}
      </FirstButton>
      <Dynamic component={tools()?.CrashTools} />
    </div>
  </main>
);
