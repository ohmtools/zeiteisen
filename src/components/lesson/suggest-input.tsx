import {
  Autocomplete,
  AutocompleteContent,
  AutocompleteInput,
  AutocompleteItem,
  AutocompleteList,
} from "@ui-sdk/solid/autocomplete";
import {
  type ComponentProps,
  createMemo,
  createSignal,
  flush,
  For,
  omit,
} from "solid-js";

import { Input } from "~/components/ui/input";
import { suggested, type Suggestion } from "~/lib/lesson/suggested";

/** A text field that offers what fits. Any other text is as good. */
export function SuggestInput(
  props: Omit<ComponentProps<typeof AutocompleteInput>, "render"> & {
    value: string;
    onValueChange: (value: string) => void;
    suggestions: Suggestion[];
  },
) {
  const field = omit(props, "value", "onValueChange", "suggestions");
  const [isAsked, setAsked] = createSignal(false);
  const found = createMemo(() =>
    isAsked() ? suggested(props.suggestions, props.value) : [],
  );
  return (
    <Autocomplete
      value={props.value}
      onValueChange={(value) => props.onValueChange(value)}
      open={found().length > 0}
      onOpenChange={(isOpen, details) => {
        setAsked(isOpen);
        flush();
        if (isOpen && found().length === 0) details.cancel();
      }}
      filter={false}
      announcement={() => null}
    >
      <AutocompleteInput
        // The text is written by the autocomplete alone.
        render={(part) => <Input {...omit(part, "value")} />}
        {...field}
        onClick={() => setAsked(true)}
        // Without a match no list is open that would notice it.
        onBlur={() => found().length === 0 && setAsked(false)}
      />
      <AutocompleteContent
        sideOffset={6}
        class="max-h-[min(18rem,var(--available-height))] w-(--anchor-width) overflow-y-auto overscroll-contain rounded-md popup-glass p-1.5 text-popover-foreground ring-1 ring-foreground/30 forced-colors:border transition-opacity duration-200 data-ending-style:opacity-0 data-starting-style:opacity-0"
      >
        <AutocompleteList>
          <For each={found()} keyed={({ value }) => value}>
            {(one) => (
              <AutocompleteItem
                value={one().value}
                label={one().value}
                class="flex cursor-default items-baseline gap-2 rounded-sm px-3 py-2 text-sm select-none data-highlighted:bg-accent forced-colors:data-highlighted:outline-2 forced-colors:data-highlighted:-outline-offset-2 forced-colors:data-highlighted:outline-[Highlight]"
              >
                <span class="min-w-0 wrap-anywhere">{one().value}</span>
                <span class="min-w-0 flex-[0_9999_auto] truncate text-xs text-muted-foreground empty:hidden">
                  {one().hint}
                </span>
              </AutocompleteItem>
            )}
          </For>
        </AutocompleteList>
      </AutocompleteContent>
    </Autocomplete>
  );
}
