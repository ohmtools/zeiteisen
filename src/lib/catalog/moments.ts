const PAUSE = 60_000;

/** When the catalog is read: one reading at a time */
export function createReadings(options: {
  /** `false`: nothing is read, and what is under way counts for nothing. */
  isWanted: () => boolean;
  /** `isCurrent`: whether what comes still counts */
  read: (isCurrent: () => boolean) => Promise<void>;
}) {
  let current: object | undefined;
  let beganAt: number | undefined;

  async function begin() {
    current = undefined;
    if (!options.isWanted()) return;
    const mine = (current = {});
    beganAt = Date.now();
    try {
      await options.read(() => current === mine && options.isWanted());
    } finally {
      if (current === mine) current = undefined;
    }
  }

  return {
    /** With another setting: what is under way counts for nothing any more. */
    beginAnew: () => void begin(),
    /** At once: somebody waits for it, or the connection is back. */
    ask() {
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
