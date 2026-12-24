// UI Events: the keyCode of a keydown an input method takes.
const TAKEN_BY_INPUT_METHOD = 229;

// For every field at once, the design's too. Not told by `isComposing`: Safari ends
// the composition before that keydown, and a phone's keyboard may count every word
// as composing, whose Enter is meant for the app.
export function keepInputMethodKeys(target: EventTarget = window) {
  target.addEventListener(
    "keydown",
    (event) => {
      if ((event as KeyboardEvent).keyCode === TAKEN_BY_INPUT_METHOD) event.stopPropagation();
    },
    true,
  );
}
