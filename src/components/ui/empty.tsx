// ohmtools/design: solid/src/components/ui/empty.tsx (copied by `ohmtools-design add`, do not edit)
import { type ComponentProps } from "@solidjs/web";

import { cn } from "~/lib/utils";

type EmptyProps = ComponentProps<"div">;

const Empty = (props: EmptyProps) => (
  <div
    data-slot="empty"
    {...props}
    class={cn(
      "gap-4 rounded-lg border-dashed p-12 flex w-full min-w-0 flex-1 flex-col items-center justify-center text-center text-balance wrap-anywhere",
      props.class,
    )}
  />
);

type EmptyHeaderProps = ComponentProps<"div">;

const EmptyHeader = (props: EmptyHeaderProps) => (
  <div
    data-slot="empty-header"
    {...props}
    class={cn("gap-2 flex max-w-sm flex-col items-center", props.class)}
  />
);

type EmptyTitleProps = ComponentProps<"div">;

const EmptyTitle = (props: EmptyTitleProps) => (
  <div
    data-slot="empty-title"
    {...props}
    class={cn("text-base font-medium tracking-tight", props.class)}
  />
);

type EmptyDescriptionProps = ComponentProps<"p">;

const EmptyDescription = (props: EmptyDescriptionProps) => (
  <p
    data-slot="empty-description"
    {...props}
    class={cn(
      "text-sm/relaxed text-muted-foreground [&>a]:underline [&>a]:underline-offset-4 [&>a:hover]:text-primary",
      props.class,
    )}
  />
);

type EmptyContentProps = ComponentProps<"div">;

const EmptyContent = (props: EmptyContentProps) => (
  <div
    data-slot="empty-content"
    {...props}
    class={cn(
      "gap-4 text-sm flex w-full max-w-sm min-w-0 flex-col items-center text-balance",
      props.class,
    )}
  />
);

export {
  Empty,
  EmptyContent,
  EmptyDescription,
  EmptyHeader,
  EmptyTitle,
  type EmptyContentProps,
  type EmptyDescriptionProps,
  type EmptyHeaderProps,
  type EmptyProps,
  type EmptyTitleProps,
};
