import { omit } from "solid-js";

import { Button, type ButtonProps } from "~/components/ui/button";
import {
  Tooltip,
  TooltipContent,
  TooltipTrigger,
} from "~/components/ui/tooltip";

/** A button whose text is short, with the whole of it as a tooltip */
export const TipButton = (
  props: Omit<ButtonProps, "style"> & { tip: string },
) => (
  <Tooltip>
    <TooltipTrigger
      {...omit(props, "tip", "variant", "size")}
      render={(trigger: ButtonProps) => (
        <Button {...trigger} variant={props.variant} size={props.size} />
      )}
    />
    <TooltipContent>{props.tip}</TooltipContent>
  </Tooltip>
);
