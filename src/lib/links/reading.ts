import type { Linked } from "./linked";

/** A link may stand amid a message: a full stop or a quote behind it is not part of it. */
function partOf(text: string) {
  const end = text.search(/[^\w.=&%-]|%(?!2[DE]|5F)/i);
  let part = end < 0 ? text : text.slice(0, end);
  for (;;) {
    const [sign] = /(?:[.=&]|%2E)$/i.exec(part.slice(-3)) ?? [];
    if (!sign) return part;
    part = part.slice(0, -sign.length);
  }
}

/** [format] The timetables of the first link in a text, of an address or its end; `undefined`: there is none. */
export function readLink(text: string): Linked[] | undefined {
  const link = /#(?=[tv]=)(.*)/s.exec(text) ?? /#(.*)/s.exec(text);
  const said = new URLSearchParams(partOf(link ? link[1] : text.trim()));
  const versions = said.getAll("v");
  if (versions.length !== 1 || Number(versions[0]) !== 1) return undefined;
  const linked = said.getAll("t").map((text): Linked => {
    const dot = text.indexOf(".");
    return dot < 0
      ? { hash: text }
      : { hash: text.slice(0, dot), bits: text.slice(dot + 1) };
  });
  return linked.length && linked.every(({ hash }) => hash) ? linked : undefined;
}
