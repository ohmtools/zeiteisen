import { currentStep } from "~/lib/ohmtools/steps";

/** Focuses an empty field as a popup opens; a phone's keyboard would hide the rest of it. */
export function focusFirst(field: HTMLElement) {
  if (currentStep() !== "narrow") field.focus({ preventScroll: true });
}

/** 229: the key belongs to the list of an input method. Phone keyboards send 13 while they compose. */
export const isEnter = ({ key, keyCode }: KeyboardEvent) =>
  key === "Enter" && keyCode !== 229;

/** Not one that closes the list of an input method */
export const isEscape = ({ key, keyCode, isComposing }: KeyboardEvent) =>
  key === "Escape" && !isComposing && keyCode !== 229;
