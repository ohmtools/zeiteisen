import { useState } from "react";

// `value` while a popup is open, then the last one it had: the popup is still
// on screen while it leaves, and must leave with its content instead of
// falling back to its empty state. The value has to keep its identity between
// renders (a prop, a state, a plain value): a new object on every render would
// never settle.
export function useWhileOpen<T>(open: boolean, value: T): T {
  const [last, setLast] = useState(value);
  if (open && !Object.is(last, value)) setLast(() => value);
  return open ? value : last;
}
