import {
  dated,
  fakeCatalog,
  profile,
  subject,
  timetable,
  weekly,
} from "../src/lib/primitives/fixtures.test-util";
import type { Degree, Locations, SemesterDates } from "../src/lib/primitives/meta";
import type { Profile } from "../src/lib/primitives/profile";
import {
  saveActive,
  saveCatalogUrl,
  saveDates,
  saveNotes,
  saveProfiles,
} from "../src/lib/primitives/storage";
import { shortHash, type Slot, type Subject } from "../src/lib/primitives/subject";

export { profile, timetable };

/** A Wednesday in the lecture period, in the odd week 43 */
export const NOW = "2026-10-21T10:00:00+02:00";

export const DATES: SemesterDates = {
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

const slot = (start: number, location: string, professor = ""): Partial<Slot> => ({
  startTime: { hour: start, minute: 0 },
  endTime: { hour: start + 1, minute: 30 },
  location,
  professor,
});

export const SUBJECTS: Subject[] = [
  subject("MA3", {
    repeat: weekly("monday", "A", slot(8, "KA.101", "Prof. Gauß")),
    degreeProgram: "B-EI",
  }),
  subject("MA3", {
    kind: ["Ue"],
    group: { category: 2, index: 1 },
    repeat: weekly("tuesday", "A", slot(10, "KA.102")),
  }),
  subject("MA3", {
    kind: ["Ue"],
    group: { category: 2, index: 2 },
    repeat: weekly("tuesday", "A", slot(14, "KA.103")),
  }),
  subject("PHY", { repeat: weekly("wednesday", "A", slot(9, "WE.001")) }),
  subject("PHY", {
    kind: ["Pr"],
    group: { category: 2, index: 1 },
    repeat: weekly("thursday", "U", slot(10, "WE.002")),
  }),
  subject("PHY", {
    kind: ["Pr"],
    group: { category: 2, index: 2 },
    repeat: weekly("thursday", "G", slot(10, "WE.002")),
  }),
  subject("SEM", { kind: ["S"], repeat: dated("2026-10-24") }),
];

export const LOCATIONS: Locations = {
  locations: [{ code: "KA", name: "Keßlerplatz", mapsUrl: "https://maps.example.org/ka" }],
};

export const DEGREE: Degree = {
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

export const NOTES = "# Diese Woche\n- [ ] Blatt 3 für @[MA3 Ue 2.1]\n";

export const BEI3 = timetable("BEI3", SUBJECTS);

export type Stored = {
  profiles?: Profile[];
  active?: string;
  dates?: SemesterDates | null;
  notes?: string;
  catalogUrl?: string;
};

/** What localStorage holds, written by the app's own code */
export function storedEntries({ profiles, active, dates = DATES, notes, catalogUrl }: Stored) {
  const entries = new Map<string, string>();
  const store = {
    getItem: (key: string) => entries.get(key) ?? null,
    setItem: (key: string, value: string) => void entries.set(key, value),
  };
  if (profiles) saveProfiles(profiles, store);
  if (active) saveActive(active, store);
  if (dates) saveDates(dates, store);
  if (notes) saveNotes(notes, store);
  if (catalogUrl) saveCatalogUrl(catalogUrl, store);
  return [...entries].map(([name, value]) => ({ name, value }));
}

export type CatalogFiles = Record<string, unknown>;

export const CATALOG: CatalogFiles = {
  "timetables/EI/BEI3.timetable": SUBJECTS,
  "timetables/EI/BEI5.timetable": [subject("RT", { repeat: weekly("friday", "A", slot(12, "")) })],
  "degrees/B-EI.degree": DEGREE,
  "locations.json": LOCATIONS,
  "dates.json": DATES,
};

/** The answers of a server with these files, by path */
export function served(files: CatalogFiles): CatalogFiles {
  const hashes = Object.entries(files)
    .filter(([path]) => !path.startsWith("timetables/"))
    .map(([path, data]) => [path, shortHash(data)]);
  const { catalog } = fakeCatalog(files, Object.fromEntries(hashes));
  return { ...files, "index.json": catalog.index };
}
