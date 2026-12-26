import time from "~/lib/texts/time.json";
import timeLate from "~/lib/texts/time-late.json";

import { textsOf } from "./language";

/** Not in the first load, where `time.json` has to do */
export const sayTime = textsOf({ ...time, ...timeLate });
