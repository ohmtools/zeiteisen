/**
 * What is typed for a catalog of one's own, as a browser writes it; `undefined`: it does not do. The
 * server's policy lets the app ask others by https alone, but for this computer.
 */
export function typedAddress(text: string): string | undefined {
  if (!URL.canParse(text)) return undefined;
  const { protocol, hostname, username, password, href } = new URL(text);
  const isSafe =
    protocol === "https:" ||
    (protocol === "http:" && ["localhost", "127.0.0.1"].includes(hostname));
  return isSafe && !username && !password && !/[?#]/.test(href)
    ? href
    : undefined;
}

const asFolder = (address: string) => address.replace(/\/?$/, "/");

/** The app's own address is no catalog of the user's, however it got into the storage. */
export const ownAddress = (address: string | null, ofApp: string) =>
  address && asFolder(address) !== asFolder(ofApp) ? address : null;

export const addressOf = (path: string, catalog: string) =>
  asFolder(catalog) + path.split("/").map(encodeURIComponent).join("/");
