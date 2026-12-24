// `http:` only here (user decision, 2026-12-22), as the image's CSP has it. No
// [::1]: a CSP cannot name an IPv6 address, the browser would block it.
export const THIS_COMPUTER = ["localhost", "127.0.0.1"];

export function catalogUrlOf(value: string): string | null {
  try {
    const url = new URL(value);
    const loads =
      url.protocol === "https:" ||
      (url.protocol === "http:" && THIS_COMPUTER.includes(url.hostname));
    const plain = !/[?#]/.test(url.href) && !url.username && !url.password;
    return loads && plain ? url.href : null;
  } catch {
    return null;
  }
}
