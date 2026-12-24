import * as z from "zod/mini";
import { de, en } from "zod/locales";
import { getLocale, localized, m } from "@/i18n";
import { cleanTimetableName } from "@/lib/names";
import { toast } from "@/lib/ohmtools/toast";
import {
  degreeSchema,
  locationsSchema,
  semesterDatesSchema,
  type SemesterDates,
} from "@/lib/primitives/meta";
import { parseTimetableFile, type TimetableSource } from "@/lib/primitives/timetable";

// zod/mini ships no locale: without one every message reads "Invalid input".
z.config(getLocale() === "de" ? de() : en());

export type UploadError = { file: string; message: string; details?: string[] };

const MAX_DETAILS = 5;

export function limit(details: string[]): string[] {
  if (details.length <= MAX_DETAILS) return details;
  return [
    ...details.slice(0, MAX_DETAILS),
    m.upload_error_more({ count: details.length - MAX_DETAILS }),
  ];
}

function formatPath(path: readonly PropertyKey[], json: unknown): string {
  let out = "";
  let node = json;
  for (const key of path) {
    node = node && typeof node === "object" ? Reflect.get(node, key) : undefined;
    if (typeof key === "number") {
      out += `[${key}]`;
      const label = labelOf(node);
      if (label) out += ` ("${label}")`;
    } else {
      out += (out ? "." : "") + String(key);
    }
  }
  return out;
}

function labelOf(node: unknown): string | undefined {
  if (!node || typeof node !== "object") return undefined;
  const label = Reflect.get(node, "name") ?? Reflect.get(node, "title");
  return typeof label === "string" ? label : undefined;
}

// zod's locale leaves the primitives' own messages in English.
const RULES: Record<string, () => string> = {
  "lectureEnd must not be before lectureStart": m.upload_issue_lecture_end,
  "endTime must be after startTime": m.upload_issue_end_time,
  "group index exceeds its category": m.upload_issue_group_index,
  "no ' right before , ] or }": m.upload_issue_apostrophe,
};

function issueDetails(error: z.core.$ZodError, json: unknown): string[] {
  return limit(
    error.issues.map((issue) => {
      const message = RULES[issue.message]?.() ?? issue.message;
      return issue.path.length > 0 ? `${formatPath(issue.path, json)}: ${message}` : message;
    }),
  );
}

export type UploadResult = {
  sources: TimetableSource[];
  errors: UploadError[];
};

export async function readTimetableFiles(files: File[]): Promise<UploadResult> {
  const result: UploadResult = { sources: [], errors: [] };

  for (const file of files) {
    let json: unknown;
    try {
      json = JSON.parse(await file.text());
    } catch {
      result.errors.push({ file: file.name, message: m.upload_error_json() });
      continue;
    }

    const parsed = parseTimetableFile(json, file.name);
    if (!("error" in parsed)) {
      result.sources.push({ ...parsed.source, name: cleanTimetableName(parsed.source.name) });
    } else if (parsed.error === "content") {
      result.errors.push({
        file: file.name,
        message: m.upload_error_shape(),
        details: issueDetails(parsed.issues, json),
      });
    } else {
      result.errors.push({ file: file.name, message: m.upload_error_name() });
    }
  }

  return result;
}

async function readJsonFile<T>(
  file: File,
  schema: z.ZodMiniType<T>,
  shape: string,
  empty?: { test: (data: T) => boolean; message: string },
): Promise<{ data: T } | { error: UploadError }> {
  let json: unknown;
  try {
    json = JSON.parse(await file.text());
  } catch {
    return { error: { file: file.name, message: m.upload_error_json() } };
  }
  const parsed = schema.safeParse(json);
  if (!parsed.success) {
    return {
      error: { file: file.name, message: shape, details: issueDetails(parsed.error, json) },
    };
  }
  if (empty?.test(parsed.data)) return { error: { file: file.name, message: empty.message } };
  return { data: parsed.data };
}

export function readDatesFile(file: File) {
  return readJsonFile(file, semesterDatesSchema, m.upload_error_dates_shape());
}

// No week shows them. The user is told, but the file is loaded: a schema that
// refuses them would refuse files, stored dates and backups that read today.
export function backwardEvents(dates: SemesterDates): string[] {
  return limit(
    dates.events
      .filter((event) => event.endDate !== undefined && event.endDate < event.startDate)
      .map((event) => localized(event.title)),
  );
}

export function readLocationsFile(file: File) {
  return readJsonFile(file, locationsSchema, m.upload_error_locations_shape(), {
    test: (data) => data.locations.length === 0,
    message: m.upload_error_locations_empty(),
  });
}

export function readDegreeFile(file: File) {
  return readJsonFile(file, degreeSchema, m.upload_error_degree_shape(), {
    test: (data) => data.subjects.length === 0,
    message: m.upload_error_degree_empty(),
  });
}

export function toastUploadError(error: UploadError) {
  toast.error(`${error.file}: ${error.message}`, { description: error.details?.join(" · ") });
}
