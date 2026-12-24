// ohmtools/design: shadcn/src/components/ui/label.tsx (copied by `ohmtools-design add`, do not edit)
import * as React from "react";
import { cn } from "@/lib/utils";

function Label({ className, ...props }: React.ComponentProps<"label">) {
  return (
    <label
      data-slot="label"
      className={cn(
        // Right after the checkbox: Base UI's is a `span`, which `peer-disabled:` never matches,
        // and a disabled `input` after it. `peer-data-disabled:` dimmed every later label, too.
        "gap-2 text-sm leading-none font-medium group-data-[disabled=true]:opacity-50 peer-disabled:opacity-50 [input[type=checkbox]:disabled+&]:opacity-50 flex items-center select-none group-data-[disabled=true]:pointer-events-none peer-disabled:cursor-not-allowed [input[type=checkbox]:disabled+&]:cursor-not-allowed",
        className,
      )}
      {...props}
    />
  );
}

export { Label };
