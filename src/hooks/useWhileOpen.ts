import { useState } from "react";

// A popup is still on screen for its exit animation when the state behind it is
// gone. `value` must keep its identity between renders, or this never settles.
export function useWhileOpen<T>(open: boolean, value: T): T {
  const [last, setLast] = useState(value);
  if (open && !Object.is(last, value)) setLast(() => value);
  return open ? value : last;
}
