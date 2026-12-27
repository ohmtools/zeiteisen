import type { JSX } from "@solidjs/web";

/** Says what comes into it. It is there before, or a screen reader would miss it. */
export const Status = (props: { children: JSX.Element }) => (
  <div role="status" class="empty:absolute">
    {props.children}
  </div>
);
