/** Else the next start offline brings the old index back: the service worker keeps what it has seen. */
export async function forgetCopies() {
  try {
    await caches.delete("catalog");
  } catch {
    // Without a cache there is nothing to forget.
  }
}
