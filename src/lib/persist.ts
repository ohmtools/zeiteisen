let asked = false;

// Firefox shows a prompt: call this only after the user saved something.
export function requestPersistence(): void {
  if (asked) return;
  asked = true;
  try {
    const storage = globalThis.navigator?.storage;
    if (!storage?.persist) return;
    void storage
      .persisted()
      .then((already) => (already ? true : storage.persist()))
      .catch(() => {});
  } catch {}
}
