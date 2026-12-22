import { useState } from "react";

// `value` must keep its identity between renders, or this never settles.
export function useWhileOpen<T>(open: boolean, value: T): T {
  const [last, setLast] = useState(value);
  if (open && !Object.is(last, value)) setLast(() => value);
  return open ? value : last;
}
