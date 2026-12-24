type Device = Pick<Navigator, "userAgent" | "platform" | "maxTouchPoints"> & {
  standalone?: boolean;
};

export function isIosBrowserTab(device: Device, installed: boolean): boolean {
  const ios =
    /iPad|iPhone|iPod/.test(device.userAgent) ||
    // iPadOS reports itself as a Mac.
    (device.platform === "MacIntel" && device.maxTouchPoints > 1);
  return ios && !installed && device.standalone !== true;
}
