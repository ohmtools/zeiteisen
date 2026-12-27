/** What stands under each key; `null`: nothing */
export type Texts = Record<string, string | null>;

/** `null`, too, where the browser gives no access */
export function readText(key: string): string | null {
  try {
    return localStorage.getItem(key);
  } catch {
    return null;
  }
}

/** Everything under this address, also what the app does not know */
export function allTexts(): Texts {
  try {
    return Object.fromEntries(Object.entries<string>(localStorage));
  } catch {
    return {};
  }
}

/** Tells of keys that were `replaced`, also by the same text: of that no `storage` event comes. */
function replacements(): BroadcastChannel | undefined {
  try {
    return new BroadcastChannel("zeiteisen replaced");
  } catch {
    // No access to the storage: Firefox gives none to this either.
    return undefined;
  }
}

/** Other data was put into the storage under these keys: what a tab still holds must not go over them. */
export function tellReplaced(keys: string[]) {
  const channel = replacements();
  channel?.postMessage(keys);
  channel?.close();
}

let isClosed = false;
/** From now on nothing is written: these keys were `replaced`, and the page is about to load anew. */
export function closeStorage(replaced: string[]) {
  isClosed = true;
  tellReplaced(replaced);
}

/** Tells that a tab has put other data, or the same again, under this key. The returned function ends it. */
export function onReplaced(key: string, heard: () => void): () => void {
  const channel = replacements();
  channel?.addEventListener("message", ({ data }) => {
    if (data.includes(key)) heard();
  });
  return () => channel?.close();
}

/** `false`: the browser refused, and the old text is still there. */
export function storeText(key: string, text: string | null): boolean {
  if (isClosed) return true;
  try {
    if (text === null) localStorage.removeItem(key);
    else localStorage.setItem(key, text);
    return true;
  } catch {
    return false;
  }
}

const roomOf = (key: string, text: string | null) =>
  text === null ? 0 : key.length + text.length;

/** What shrinks goes first, so that all of it fits wherever the old and the new texts do. */
function changesTo(texts: Texts) {
  return Object.entries(texts)
    .map(([key, text]) => ({ key, text, before: readText(key) }))
    .toSorted(
      (one, other) =>
        roomOf(one.key, one.text) -
        roomOf(one.key, one.before) -
        (roomOf(other.key, other.text) - roomOf(other.key, other.before)),
    );
}

/**
 * All of them or none: `false` says that everything is, text for text, as it was. Nothing is removed on
 * the way but what `texts` removes, or another tab would take it for deleted.
 */
export function storeTogether(texts: Texts): boolean {
  if (isClosed) return true;
  const before: Texts = {};
  for (const change of changesTo(texts)) {
    if (!storeText(change.key, change.text)) {
      for (const { key, text } of changesTo(before)) storeText(key, text);
      return false;
    }
    before[change.key] = change.before;
  }
  return true;
}

/** In ms */
const SETTLES = 50;

/**
 * Tells that a key may have another text: another tab stored it or emptied everything, or the page comes back
 * from the browser's history, where it heard nothing. A little later: what the other tab wrote and took back in
 * one go, as the browser refused a part of it, is not seen. The returned function ends it.
 */
export function onOtherText(key: string, heard: () => void): () => void {
  const listening = new AbortController();
  const { signal } = listening;
  let waiting: ReturnType<typeof setTimeout> | undefined;
  const hear = () => {
    waiting = undefined;
    heard();
  };
  addEventListener(
    "storage",
    (event) => {
      if (event.key === key || event.key === null)
        waiting ??= setTimeout(hear, SETTLES);
    },
    { signal },
  );
  addEventListener(
    "pageshow",
    (event) => {
      if (event.persisted) heard();
    },
    { signal },
  );
  return () => {
    listening.abort();
    clearTimeout(waiting);
  };
}
