import { TriangleAlert } from "@lucide/solid";

export const Hint = (props: { children: string }) => (
  <p class="flex gap-2 text-xs text-warning">
    <TriangleAlert class="size-4 shrink-0" />
    <span class="min-w-0 wrap-anywhere">{props.children}</span>
  </p>
);
