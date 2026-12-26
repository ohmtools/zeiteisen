import { CloudOff } from "@lucide/solid";
import { Show } from "solid-js";

import { Button } from "~/components/ui/button";
import common from "~/lib/texts/common.json";
import groups from "~/lib/texts/groups.json";
import { textsOf } from "~/state/language";
import { useLater } from "~/state/later";

const text = textsOf({ ...groups, ...common });

/** Why nothing of the catalog is listed. That a site has none is no reason to say something. */
export function CatalogNotice(props: { isOffline: boolean }) {
  const { catalog } = useLater();
  return (
    <Show
      when={props.isOffline || catalog.isUnreachable()}
      fallback={
        <Show when={catalog.isSearching() && !catalog.index()}>
          <p class="text-sm text-muted-foreground">{text("catalogLoading")}</p>
        </Show>
      }
    >
      <div class="flex flex-wrap items-center gap-3 rounded-lg bg-muted p-3 text-sm">
        <CloudOff class="size-4 shrink-0 text-muted-foreground" />
        <div class="min-w-0 flex-1 basis-48">
          <p class="font-medium">{text("catalogUnreachable")}</p>
          <p class="text-xs text-muted-foreground">
            {text("catalogUnreachableText")}
          </p>
        </div>
        <Button variant="outline" size="sm" onClick={() => catalog.ask()}>
          {text("tryAgain")}
        </Button>
      </div>
    </Show>
  );
}
