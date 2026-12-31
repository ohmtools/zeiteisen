import { createMediaQuery } from "@solid-primitives/media";
import { type ComponentProps, Dynamic, type JSX } from "@solidjs/web";
import { createSignal, merge, omit } from "solid-js";

import { LatePlace } from "~/components/ohmtools/late-place";
import type { ButtonProps } from "~/components/ui/button";
import { late } from "~/lib/ohmtools/late";
import { QUERIES } from "~/lib/ohmtools/steps";

/**
 * The classes that the design's `Button` puts together, held by the test. `Button` itself brings cva and
 * tailwind-merge along, 13 kB for the first load.
 */
const ALL =
  "rounded-md border border-transparent bg-clip-padding text-sm font-medium focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/50 active:not-aria-[haspopup]:translate-y-px aria-invalid:border-destructive aria-invalid:ring-3 aria-invalid:ring-destructive/20 dark:aria-invalid:border-destructive/50 dark:aria-invalid:ring-destructive/40 aria-invalid:focus-visible:ring-destructive dark:aria-invalid:focus-visible:ring-destructive [&_svg:not([class*='size-'])]:size-4 inline-flex max-w-full shrink-0 items-center justify-center wrap-anywhere transition-all outline-none select-none disabled:pointer-events-none disabled:opacity-50 aria-disabled:opacity-50 aria-pressed:bg-(--pressed,var(--accent)) aria-pressed:hover:bg-(--pressed,var(--accent)) dark:aria-pressed:bg-(--pressed,var(--accent)) dark:aria-pressed:hover:bg-(--pressed,var(--accent)) [&_svg]:pointer-events-none [&_svg]:shrink-0";
const LOOKS = {
  ghost:
    "hover:bg-muted hover:text-foreground aria-expanded:bg-muted aria-expanded:text-foreground dark:hover:bg-muted/50",
  default:
    "bg-primary text-primary-foreground hover:bg-primary/80 aria-pressed:text-accent-foreground",
  secondary:
    "bg-secondary text-secondary-foreground hover:bg-[color-mix(in_oklch,var(--secondary),var(--foreground)_5%)] aria-expanded:bg-secondary aria-expanded:text-secondary-foreground [--pressed:color-mix(in_oklch,var(--secondary),var(--foreground)_15%)]",
};
const TEXT =
  "h-fit min-h-9 gap-1.5 px-2.5 py-1.5 has-data-[icon=inline-end]:pr-2 has-data-[icon=inline-start]:pl-2";
/** With large text on a phone a row of them would leave no room for names: there they grow with the page alone. */
const ICON = "size-9 max-[20rem]:w-[7.5vw]";

/** `class` is added and not merged: nothing in it may contradict the button's own */
type Props = Omit<ComponentProps<"button">, "class"> & { class?: string };
type Press = (
  event: MouseEvent & { currentTarget: HTMLButtonElement; target: Element },
) => void;

/** As one text: Solid adds a list class by class, 43 for each button, 10 ms of a slow phone's start. */
const classOf = (...parts: (string | undefined)[]) =>
  parts.filter(Boolean).join(" ");

export const FirstButton = (props: Props & { look?: keyof typeof LOOKS }) => (
  <button
    type="button"
    data-slot="button"
    {...omit(props, "look")}
    class={classOf(ALL, LOOKS[props.look ?? "ghost"], TEXT, props.class)}
  />
);

const parts = late(() => import("~/components/ohmtools/icon-button-tip"));

/** The design's `IconButton`: its name as a tooltip where there is a mouse, also while it is disabled */
export function FirstIconButton(
  props: Omit<Props, "children" | "aria-label" | "onClick"> & {
    onClick?: Press;
    name: string;
    /** Says more than the name, such as the key that does the same */
    tip?: string;
    children: JSX.Element;
  },
) {
  const isOff = () => Boolean(props.disabled);
  const button = merge(
    omit(props, "name", "tip", "children", "disabled", "onClick"),
    {
      get "aria-disabled"() {
        return isOff() ? "true" : props["aria-disabled"];
      },
      onClick: ((event) => {
        if (!isOff()) props.onClick?.(event);
      }) satisfies Press,
    },
  );
  const hover = createMediaQuery(QUERIES.hover);
  const [tipped, setTipped] = createSignal<ButtonProps>(
    {},
    { ownedWrite: true },
  );
  const both = merge(button, () => tipped(), {
    // Both may come later than the button.
    get ref() {
      return [props.ref, tipped().ref];
    },
  });
  const forTip = omit(button, "ref");
  return (
    <>
      <button
        type="button"
        data-slot="button"
        {...both}
        aria-label={props.name}
        class={classOf(
          ALL,
          isOff() ? "translate-y-0!" : LOOKS.ghost,
          ICON,
          props.class,
        )}
      >
        {props.children}
      </button>
      <LatePlace>
        <Dynamic
          component={hover() ? parts()?.Tip : undefined}
          {...forTip}
          tip={props.tip ?? props.name}
          renderTrigger={(trigger: ButtonProps) =>
            void setTipped(() => trigger)
          }
        />
      </LatePlace>
    </>
  );
}
