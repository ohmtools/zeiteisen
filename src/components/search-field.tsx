import { Search } from "@lucide/solid";

import { Input } from "~/components/ui/input";

export const SearchField = (props: {
  label: string;
  placeholder: string;
  value: string;
  onInput: (value: string) => void;
}) => (
  <div class="relative">
    <Search class="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-muted-foreground" />
    <Input
      type="search"
      aria-label={props.label}
      placeholder={props.placeholder}
      autocomplete="off"
      value={props.value}
      onValueChange={props.onInput}
      class="pl-9"
    />
  </div>
);
