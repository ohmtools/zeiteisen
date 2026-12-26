import { toast } from "~/lib/ohmtools/toasts";

import { holdRestWhile } from "./at-rest";

/** The toast that offers a new version */
export const UPDATE = "update";

holdRestWhile(() =>
  toast.toasts().some(({ id, action }) => action && id !== UPDATE),
);
