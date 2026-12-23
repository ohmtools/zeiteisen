import { useState, type RefObject } from "react";
import { useStep } from "@/lib/ohmtools/steps";

export function useInitialFocus<T extends HTMLElement>(
  open: boolean,
  field: RefObject<T | null>,
): RefObject<T | null> | undefined {
  const step = useStep();
  const [at, setAt] = useState({ step, turned: false });
  if (at.step !== step || (!open && at.turned)) setAt({ step, turned: open });
  return at.turned ? undefined : field;
}
