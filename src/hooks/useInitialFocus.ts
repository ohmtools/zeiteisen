import { useState, type RefObject } from "react";
import { currentStep, useStep } from "@/lib/ohmtools/steps";

// None once the device was turned: the dialog is built anew then, would scroll to
// its first field and bring up the keyboard.
export function useInitialFocus<T extends HTMLElement>(
  open: boolean,
  field: RefObject<T | null>,
): (() => T | null | undefined) | undefined {
  const step = useStep();
  const [at, setAt] = useState({ step, turned: false });
  if (at.step !== step || (!open && at.turned)) setAt({ step, turned: open });
  // The turned phone's page asks before this has rendered for it.
  return at.turned ? undefined : () => (currentStep() === at.step ? field.current : undefined);
}
