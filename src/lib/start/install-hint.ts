type Device = Pick<Navigator, "userAgent" | "platform" | "maxTouchPoints"> & {
  /** Apple's own */
  standalone?: boolean;
  isInstalled: boolean;
};

/** An iPhone or iPad with the app in a tab: Safari deletes its data after seven days without a visit. */
export function isInTabOfApple(device: Device) {
  const { userAgent, platform, maxTouchPoints, standalone, isInstalled } =
    device;
  // An iPad calls itself a Mac.
  const isOfApple =
    /iPhone|iPad|iPod/.test(userAgent) ||
    (platform === "MacIntel" && maxTouchPoints > 1);
  return isOfApple && !standalone && !isInstalled;
}
