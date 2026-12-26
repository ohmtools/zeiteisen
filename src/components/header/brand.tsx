import { createUniqueId } from "solid-js";

import { textsOf } from "~/state/language";
import header from "~/lib/texts/header.json";

const text = textsOf(header);

/** `public/logo.svg`, cropped to the glyph and without its shadow; its white parts in the colour of the text */
function Logo(props: { class?: string }) {
  const id = createUniqueId();
  const gradient = (name: string, from: string, to: string) => (
    <linearGradient id={`${id}-${name}`} x1="0" y1="0" x2="0" y2="1">
      <stop offset="0" stop-color={from} />
      <stop offset="1" stop-color={to} />
    </linearGradient>
  );
  const colour = (name: string) => `url(#${id}-${name})`;
  return (
    <svg
      viewBox="64 58 384 384"
      class={["size-7 shrink-0", props.class]}
      fill="currentColor"
      aria-hidden="true"
    >
      <defs>
        {gradient("red", "#F04444", "#C81E1E")}
        {gradient("orange", "#FB923C", "#EA580C")}
        {gradient("blue", "#4C8DF6", "#1D4ED8")}
      </defs>
      <path d="M256 150V92" stroke="currentColor" stroke-width="24" />
      <circle
        cx="256"
        cy="286"
        r="140"
        fill="none"
        stroke="currentColor"
        stroke-width="32"
      />
      <circle cx="256" cy="88" r="30" fill={colour("red")} />
      <rect x="178" y="212" width="66" height="68" rx="14" />
      <rect
        x="178"
        y="292"
        width="66"
        height="68"
        rx="14"
        fill={colour("blue")}
      />
      <rect
        x="258"
        y="212"
        width="76"
        height="148"
        rx="14"
        fill={colour("orange")}
      />
    </svg>
  );
}

/** The name gives way to the profile's where there is little room. */
export const Brand = (props: { isAlone: boolean }) => (
  <>
    <Logo class={props.isAlone ? "" : "max-[18rem]:hidden"} />
    <span
      class={[
        "font-heading text-base font-semibold whitespace-nowrap",
        { "narrow:hidden short:hidden": !props.isAlone },
      ]}
    >
      {text("appName")}
    </span>
  </>
);
