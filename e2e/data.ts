import { hash, serialize } from "ohash";

// What the app reads, as it lies in the storage, in files and in the catalog. Written out here, not
// with the app's own types: these forms are released, and a test has to notice when one changes.

export type Time = { hour: number; minute: number };

export type Slot = {
  professor: string;
  location: string;
  startTime: Time;
  endTime: Time;
};

export type Repeat =
  | { type: "I"; dates: (Slot & { date: string })[] }
  | ({ type: string; day: string } & Slot);

export type Subject = {
  repeat: Repeat;
  name: string;
  kind: string[];
  degreeProgram?: string;
  group?: { category: number; index: number };
  onDemand: boolean;
  note?: string;
};

export type Origin = { kind: "catalog"; path: string } | { kind: "local" };

export type Timetable = {
  name: string;
  origin: Origin;
  rejected: string[];
  subjects: { subjects: Subject[]; extra: { enabled: boolean }[] };
};

export type Profile = {
  name: string;
  locked: boolean;
  timetables: Timetable[];
};

/** A Wednesday in the lecture period, in the odd week 43 */
export const NOW = "2026-10-21T10:00:00+02:00";

export const time = (text: string): Time => {
  const [hour, minute] = text.split(":").map(Number);
  return { hour, minute };
};

/** "08:00–09:30" in a room, with a lecturer */
export const slot = (times: string, location = "", professor = ""): Slot => {
  const [start, end] = times.split("–");
  return {
    professor,
    location,
    startTime: time(start),
    endTime: time(end),
  };
};

export const weekly = (
  day: string,
  type: string,
  times: string,
  location?: string,
  professor?: string,
): Repeat => ({ type, day, ...slot(times, location, professor) });

export const dated = (
  dates: string[],
  times = "08:00–09:30",
  location?: string,
  professor?: string,
): Repeat => ({
  type: "I",
  dates: dates.map((date) => ({ date, ...slot(times, location, professor) })),
});

/** With its fields in the order in which the app writes them */
export const subject = (
  name: string,
  {
    repeat = weekly("monday", "A", "08:00–09:30"),
    kind = ["SU"],
    degreeProgram,
    group,
    onDemand = false,
    note,
  }: Partial<Omit<Subject, "group">> & { group?: string },
): Subject => {
  const [category, index] = group?.split(".").map(Number) ?? [];
  return {
    repeat,
    name,
    kind,
    ...(degreeProgram !== undefined && { degreeProgram }),
    ...(group && { group: { category, index } }),
    onDemand,
    ...(note !== undefined && { note }),
  };
};

export const timetable = (
  name: string,
  subjects: Subject[],
  {
    off = [],
    origin = { kind: "local" },
    rejected = [],
  }: { off?: number[]; origin?: Origin; rejected?: string[] } = {},
): Timetable => ({
  name,
  origin,
  rejected,
  subjects: {
    subjects,
    extra: subjects.map((_, i) => ({ enabled: !off.includes(i) })),
  },
});

export const profile = (
  name: string,
  timetables: Timetable[] = [],
  locked = false,
): Profile => ({ name, locked, timetables });

export const DATES = {
  year: 2026,
  lectureStart: "2026-10-05",
  lectureEnd: "2027-01-22",
  events: [
    {
      title: { de: "Rückmeldung", en: "Re-registration" },
      startDate: "2026-10-22",
      endDate: "2026-10-23",
      noLectures: false,
    },
    {
      title: { de: "Allerheiligen", en: "All Saints' Day" },
      startDate: "2026-11-03",
      noLectures: true,
    },
  ],
};

export const SUBJECTS: Subject[] = [
  subject("MA3", {
    repeat: weekly("monday", "A", "08:00–09:30", "KA.101", "Prof. Gauß"),
    degreeProgram: "B-EI",
  }),
  subject("MA3", {
    kind: ["Ue"],
    group: "2.1",
    repeat: weekly("tuesday", "A", "10:00–11:30", "KA.102"),
  }),
  subject("MA3", {
    kind: ["Ue"],
    group: "2.2",
    repeat: weekly("tuesday", "A", "14:00–15:30", "KA.103"),
  }),
  subject("PHY", {
    repeat: weekly("wednesday", "A", "09:00–10:30", "WE.001"),
  }),
  subject("PHY", {
    kind: ["Pr"],
    group: "2.1",
    repeat: weekly("thursday", "U", "10:00–11:30", "WE.002"),
  }),
  subject("PHY", {
    kind: ["Pr"],
    group: "2.2",
    repeat: weekly("thursday", "G", "10:00–11:30", "WE.002"),
  }),
  subject("SEM", { kind: ["S"], repeat: dated(["2026-10-24"]) }),
];

export const BEI3 = timetable("BEI3", SUBJECTS);

export const LOCATIONS = {
  locations: [
    {
      code: "KA",
      name: "Keßlerplatz",
      mapsUrl: "https://maps.example.org/ka",
    },
  ],
};

export const DEGREE = {
  subjects: [
    {
      code: "MA3",
      name: { de: "Mathematik 3", en: "Mathematics 3" },
      sws: { lecture: 4, exercise: 2, laboratory: 0 },
      lp: 6,
      description: { de: "Reihen und Integrale", en: "Series and integrals" },
      test: { de: "Klausur, 90 Minuten", en: "Written, 90 minutes" },
    },
  ],
};

export type Stored = {
  profiles?: Profile[];
  active?: string;
  dates?: unknown;
  notes?: string;
  catalogUrl?: string;
  /** Any other key, as it is */
  raw?: Record<string, string>;
};

/** What `localStorage` holds */
export function storedEntries({
  profiles,
  active,
  dates = DATES,
  notes,
  catalogUrl,
  raw = {},
}: Stored) {
  const values = {
    "tt.profiles.v1": profiles,
    "tt.active.v1": active,
    "tt.dates.v1": dates ?? undefined,
    "tt.notes.v1": notes,
    "tt.catalogurl.v1": catalogUrl,
  };
  return [
    ...Object.entries(values)
      .filter(([, value]) => value !== undefined)
      .map(([name, value]) => ({ name, value: JSON.stringify(value) })),
    ...Object.entries(raw).map(([name, value]) => ({ name, value })),
  ];
}

export const shortHash = (value: unknown) => hash(value).slice(0, 8);

/** The name of a timetable's content in links and in the catalog, whatever the order of its classes */
export const hashOf = (subjects: Subject[]) =>
  shortHash(
    subjects
      .map((one) => [serialize(one), one] as const)
      .sort(([a], [b]) => (a < b ? -1 : a > b ? 1 : 0))
      .map(([, one]) => one),
  );

export type CatalogFiles = Record<string, unknown>;

export const CATALOG: CatalogFiles = {
  "timetables/EI/BEI3.timetable": SUBJECTS,
  "timetables/EI/BEI5.timetable": [
    subject("RT", { repeat: weekly("friday", "A", "12:00–13:30") }),
  ],
  "degrees/B-EI.degree": DEGREE,
  "locations.json": LOCATIONS,
  "dates.json": DATES,
};

const kindOf = (path: string) =>
  path.startsWith("timetables/")
    ? "timetables"
    : path.startsWith("degrees/")
      ? "degrees"
      : path.replace(".json", "");

/** The answers of a server with these files, by path */
export const served = (files: CatalogFiles): CatalogFiles => ({
  "index.json": {
    version: 1,
    files: Object.entries(files).map(([path, data]) => ({
      path,
      kind: kindOf(path),
      hash: path.startsWith("timetables/")
        ? hashOf(data as Subject[])
        : shortHash(data),
    })),
  },
  ...files,
});
