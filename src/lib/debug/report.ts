/** One part of the debug info: its lines, or a promise of them */
export interface ReportPart {
  title: string;
  lines: () => string[] | Promise<string[]>;
}

/** `512 B`, `1.5 KB`, `2.0 MB` */
export function sizeText(bytes: number) {
  const units = ["B", "KB", "MB", "GB"];
  let unit = 0;
  while (bytes >= 1024 && unit < units.length - 1) {
    bytes /= 1024;
    unit++;
  }
  return `${unit ? bytes.toFixed(1) : bytes} ${units[unit]}`;
}

/** `59s`, `1m 0s`, `47h 0m`, `2d 0h` */
export function spanText(ms: number) {
  const seconds = Math.max(0, Math.floor(ms / 1000));
  const minutes = Math.floor(seconds / 60);
  const hours = Math.floor(minutes / 60);
  if (hours >= 48) return `${Math.floor(hours / 24)}d ${hours % 24}h`;
  if (hours) return `${hours}h ${minutes % 60}m`;
  if (minutes) return `${minutes}m ${seconds % 60}s`;
  return `${seconds}s`;
}

const PATIENCE = 5000;
const silence = () =>
  new Promise<never>((_, reject) =>
    setTimeout(reject, PATIENCE, new Error("no answer")),
  );

async function linesOf({ lines }: ReportPart) {
  try {
    return await Promise.race([lines(), silence()]);
  } catch (error) {
    return [
      `failed: ${error instanceof Error ? error.message : String(error)}`,
    ];
  }
}

/** English in both languages: it is for a bug report. A part that fails or is silent says so, the others are there. */
export async function reportOf(parts: ReportPart[]) {
  const texts = await Promise.all(
    parts.map(async (part) =>
      [
        `## ${part.title}`,
        ...(await linesOf(part)).map((line) => `  ${line}`),
      ].join("\n"),
    ),
  );
  return `${["Zeiteisen debug info", ...texts].join("\n\n")}\n`;
}
