const PAUSE = 60_000;

/** When the catalog is read: one reading at a time */
export function createReadings(options: {
  /** `false`: nothing is read, and what is under way counts for nothing. */
  isWanted: () => boolean;
  /** `isCurrent`: whether what comes still counts. `false`: something did not come. */
  read: (isCurrent: () => boolean) => Promise<boolean>;
}) {
  let current: object | undefined;
  let beganAt: number | undefined;
  /** The connection came back while something was read. */
  let isBack = false;

  async function begin() {
    current = undefined;
    if (!options.isWanted()) return;
    const mine = (current = {});
    beganAt = Date.now();
    isBack = false;
    let hasCome = false;
    try {
      hasCome = await options.read(
        () => current === mine && options.isWanted(),
      );
    } finally {
      if (current === mine) {
        current = undefined;
        // It may have been lost with the connection before.
        if (!hasCome && isBack) void begin();
      }
    }
  }

  return {
    /** With another setting: what is under way counts for nothing any more. */
    beginAnew: () => void begin(),
    /** At once: somebody waits for it. */
    ask() {
      if (!current) void begin();
    },
    /** The connection is back: at once, or once more if what is under way does not come. */
    reconnect() {
      isBack = true;
      if (!current) void begin();
    },
    /** The app came to the front, or some time has gone by. The clock may have been set back. */
    remind() {
      const isDue =
        beganAt === undefined || Math.abs(Date.now() - beganAt) >= PAUSE;
      if (!current && isDue) void begin();
    },
  };
}
