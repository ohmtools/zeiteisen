import { omit } from "solid-js";

import { Button, type ButtonProps } from "~/components/ui/button";
import {
  Tooltip,
  TooltipContent,
  TooltipTrigger,
} from "~/components/ui/tooltip";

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
