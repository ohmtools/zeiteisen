// UI Events: the keyCode of a keydown an input method takes.
const TAKEN_BY_INPUT_METHOD = 229;

export function keepInputMethodKeys(target: EventTarget = window) {
  target.addEventListener(
    "keydown",
    (event) => {
      if ((event as KeyboardEvent).keyCode === TAKEN_BY_INPUT_METHOD) event.stopPropagation();
    },
    true,
  );
}
