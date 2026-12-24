import { hash, serialize } from "ohash";
import * as z from "zod/mini";
import { groupName, groupSchema, type Group } from "./group";
import type { Catalog } from "./catalog";
import type { Profile } from "./profile";
import type { TimetableName, TimetableSource } from "./timetable";

// The university's own codes: A every week, G even and U odd ISO weeks, SH1/SH2 a half of the
// semester, G1/G2/U1/U2 every four weeks (`cycleCode`), I listed dates only.
export type RepeatType = "I" | "A" | "G" | "U" | "SH1" | "SH2" | "G1" | "G2" | "U1" | "U2";

export type WeeklyRepeatType = Exclude<RepeatType, "I">;

export const WEEKLY_REPEAT_TYPES = [
  "A",
  "G",
  "U",
  "G1",
  "G2",
  "U1",
  "U2",
  "SH1",
  "SH2",
] as const satisfies readonly WeeklyRepeatType[];

export const REPEAT_TYPES: readonly RepeatType[] = [...WEEKLY_REPEAT_TYPES, "I"];

export type Slot = {
  professor: string;
  location: string;
  startTime: Time;
  endTime: Time;
};

export type DatedSlot = Slot & { date: string };

// Codes are bare strings, without named constants (user decision). The university's N is I with one
// date.
export type Repeat =
  | { type: "I"; dates: DatedSlot[] }
  | ({ type: WeeklyRepeatType; day: Day } & Slot);

export const Kind = {
  Lecture: "SU",
  Laboratory: "Pr",
  Exercise: "Ue",
  Tutorial: "Tu",
  Seminar: "S",
  Elective: "WF",
} as const;

export type Kind = (typeof Kind)[keyof typeof Kind];

export function kindLabel(kinds: Kind[]): string {
  return kinds.join(",");
}

export const Day = {
  Monday: "monday",
  Tuesday: "tuesday",
  Wednesday: "wednesday",
  Thursday: "thursday",
  Friday: "friday",
  other: "other",
} as const;

export type Day = (typeof Day)[keyof typeof Day];

export type Time = {
  hour: number;
  minute: number;
};

export function minutesOf(t: Time): number {
  return t.hour * 60 + t.minute;
}

export function formatTime(time: Time): string {
  return String(time.hour).padStart(2, "0") + ":" + String(time.minute).padStart(2, "0");
}

export function parseTime(value: string): Time | null {
  const match = /^(\d{1,2}):(\d{2})$/.exec(value.trim());
  if (!match) return null;
  const hour = Number(match[1]);
  const minute = Number(match[2]);
  if (hour > 23 || minute > 59) return null;
  return { hour, minute };
}

export function endsAfterStart(slot: { startTime: Time; endTime: Time }): boolean {
  return minutesOf(slot.endTime) > minutesOf(slot.startTime);
}

export function isIsoDate(value: string): boolean {
  return isoDateSchema.safeParse(value).success;
}

export type DegreeProgram = string;

export type Subject = {
  repeat: Repeat;
  name: string;
  kind: Kind[];
  degreeProgram?: DegreeProgram;
  group?: Group;
  note?: string;
  onDemand: boolean;
};

export type SubjectKey = string;

// Not unique (BEI3 lists ELK1:SU:2.1 twice): a subject is addressed by its index.
export type SubjectID = string;

export function getSubjectKey(s: Subject): SubjectKey {
  return s.name + ":" + kindLabel(s.kind);
}

export function getSubjectID(s: Subject): SubjectID {
  const key = getSubjectKey(s);
  return s.group ? key + ":" + groupName(s.group) : key;
}

export function sameSubject(a: Subject, b: Subject): boolean {
  return serialize(a) === serialize(b);
}

export function isDuplicate<T extends object>(
  subjects: Subjects<T>,
  subject: Subject,
  except?: number,
): boolean {
  return subjects.some((other, _, i) => i !== except && sameSubject(other, subject));
}

export type SubjectsHash = string;

// Enough for a device, which holds at most a few hundred subjects.
export const HASH_LENGTH = 8;

export function shortHash(value: unknown): string {
  return hash(value).slice(0, HASH_LENGTH);
}

export type SubjectsOrigin = { kind: "catalog"; path: string } | { kind: "local" };

export type SubjectsSource = {
  name: TimetableName;
  origin: SubjectsOrigin;
  load: () => Promise<Subject[] | null>;
};

export function findSubjects(
  hash: SubjectsHash,
  profiles: readonly Profile[],
  catalog?: Catalog,
): SubjectsSource[] {
  const held = profiles
    .flatMap((profile) => profile.timetables)
    .filter((timetable) => timetable.subjects.hash() === hash)
    .map(sourceOf);
  return [...held, ...(catalog?.sources(hash) ?? [])];
}

export function sourceOf(timetable: TimetableSource): SubjectsSource {
  return {
    name: timetable.name,
    origin: timetable.origin,
    load: () => Promise.resolve(timetable.subjects.toSubjects()),
  };
}

export function subjectsHash(subjects: readonly Subject[]): SubjectsHash {
  return Subjects.fromSubjects(subjects, () => ({})).hash();
}

export type SerializedSubjects<T> = {
  subjects: Subject[];
  extra: T[];
};

export class Subjects<T extends object> {
  readonly #subjects: Subject[];
  readonly #extra: T[];

  constructor(subjects: readonly Subject[], extra: readonly T[]) {
    if (extra.length !== subjects.length) {
      throw new Error(`length mismatch: ${subjects.length} subjects vs ${extra.length} flags`);
    }

    this.#subjects = [...subjects];
    this.#extra = [...extra];
  }

  static empty<T extends object>(): Subjects<T> {
    return new Subjects<T>([], []);
  }

  static fromSubjects<T extends object>(
    subjects: readonly Subject[],
    makeExtra: () => T,
  ): Subjects<T> {
    return new Subjects<T>(
      subjects,
      subjects.map(() => makeExtra()),
    );
  }

  static fromJSON<T extends object>(json: SerializedSubjects<T>): Subjects<T> {
    return new Subjects(json.subjects, json.extra);
  }

  get length(): number {
    return this.#subjects.length;
  }

  get isEmpty(): boolean {
    return this.#subjects.length === 0;
  }

  getSubject(index: number): Subject {
    this.#assertIndex(index);
    return this.#subjects[index];
  }

  getExtra(index: number): T {
    this.#assertIndex(index);
    return this.#extra[index];
  }

  toSubjects(): Subject[] {
    return [...this.#subjects];
  }

  toExtra(): T[] {
    return [...this.#extra];
  }

  toJSON(): SerializedSubjects<T> {
    return { subjects: this.toSubjects(), extra: this.toExtra() };
  }

  toView(): (Subject & { extra: T; index: number })[] {
    return this.#subjects.map((s, i) => ({
      ...s,
      extra: this.#extra[i],
      index: i,
    }));
  }

  *[Symbol.iterator](): IterableIterator<{ subject: Subject; extra: T; index: number }> {
    for (let i = 0; i < this.#subjects.length; i++) {
      yield { subject: this.#subjects[i], extra: this.#extra[i], index: i };
    }
  }

  map<U>(fn: (subject: Subject, extra: T, index: number) => U): U[] {
    return this.#subjects.map((s, i) => fn(s, this.#extra[i], i));
  }

  forEach(fn: (subject: Subject, extra: T, index: number) => void): void {
    this.#subjects.forEach((s, i) => fn(s, this.#extra[i], i));
  }

  find(
    pred: (s: Subject, e: T, i: number) => boolean,
  ): { subject: Subject; extra: T; index: number } | undefined {
    for (const entry of this) if (pred(entry.subject, entry.extra, entry.index)) return entry;
    return undefined;
  }

  some(pred: (s: Subject, e: T, i: number) => boolean): boolean {
    return this.#subjects.some((s, i) => pred(s, this.#extra[i], i));
  }

  every(pred: (s: Subject, e: T, i: number) => boolean): boolean {
    return this.#subjects.every((s, i) => pred(s, this.#extra[i], i));
  }

  withMappedSubjects(fn: (s: Subject, index: number) => Subject): Subjects<T> {
    return new Subjects(this.#subjects.map(fn), this.#extra);
  }

  withMappedExtra<U extends object>(fn: (e: T, index: number) => U): Subjects<U> {
    return new Subjects(this.#subjects, this.#extra.map(fn));
  }

  with(index: number, value: T): Subjects<T> {
    this.#assertIndex(index);
    const next = [...this.#extra];
    next[index] = value;
    return new Subjects(this.#subjects, next);
  }

  withAllExtra(value: T): Subjects<T> {
    return new Subjects(
      this.#subjects,
      this.#subjects.map(() => value),
    );
  }

  withSubject(index: number, subject: Subject): Subjects<T> {
    this.#assertIndex(index);
    const next = [...this.#subjects];
    next[index] = subject;
    return new Subjects(next, this.#extra);
  }

  withPatch(index: number, patch: Partial<Subject>): Subjects<T> {
    this.#assertIndex(index);
    return this.withSubject(index, { ...this.#subjects[index], ...patch });
  }

  withUpdate(index: number, fn: (s: Subject) => Subject): Subjects<T> {
    this.#assertIndex(index);
    return this.withSubject(index, fn(this.#subjects[index]));
  }

  withAdded(subject: Subject, extra: T): Subjects<T> {
    return new Subjects([...this.#subjects, subject], [...this.#extra, extra]);
  }

  withInserted(index: number, subject: Subject, extra: T): Subjects<T> {
    if (index < 0 || index > this.length) throw new RangeError(`index ${index} out of bounds`);
    const ns = [...this.#subjects];
    const ne = [...this.#extra];
    ns.splice(index, 0, subject);
    ne.splice(index, 0, extra);
    return new Subjects(ns, ne);
  }

  withRemoved(index: number): Subjects<T> {
    this.#assertIndex(index);
    const ns = [...this.#subjects];
    const ne = [...this.#extra];
    ns.splice(index, 1);
    ne.splice(index, 1);
    return new Subjects(ns, ne);
  }

  withFiltered(pred: (s: Subject, extra: T, index: number) => boolean): Subjects<T> {
    const ns: Subject[] = [];
    const ne: T[] = [];
    for (let i = 0; i < this.length; i++) {
      if (pred(this.#subjects[i], this.#extra[i], i)) {
        ns.push(this.#subjects[i]);
        ne.push(this.#extra[i]);
      }
    }
    return new Subjects(ns, ne);
  }

  withSorted(compareFn?: (a: Subject, b: Subject) => number): Subjects<T> {
    const order = this.#subjects.map((_, i) => i);
    order.sort((a, b) => (compareFn ? compareFn(this.#subjects[a], this.#subjects[b]) : 0));
    return this.#permute(order);
  }

  withNewSubjects(after: readonly Subject[], fresh: () => T): Subjects<T> {
    const keyOf = (subject: Subject) => serialize({ ...subject, note: subject.note || undefined });
    const kept = new Map<string, T[]>();
    this.forEach((subject, extra) => {
      const key = keyOf(subject);
      kept.set(key, [...(kept.get(key) ?? []), extra]);
    });
    return new Subjects(
      after,
      after.map((subject) => kept.get(keyOf(subject))?.shift() ?? fresh()),
    );
  }

  toCanonical(): Subjects<T> {
    const order = this.#subjects
      .map((s, i): [number, string] => [i, serialize(s)])
      .sort((a, b) => (a[1] < b[1] ? -1 : a[1] > b[1] ? 1 : 0))
      .map(([i]) => i);
    return this.#permute(order);
  }

  // Computed on every call, without a cache (user decision): the app keeps it off the startup path.
  hash(): SubjectsHash {
    return shortHash(this.toCanonical().toSubjects());
  }

  #permute(order: number[]): Subjects<T> {
    return new Subjects(
      order.map((i) => this.#subjects[i]),
      order.map((i) => this.#extra[i]),
    );
  }

  #assertIndex(index: number): void {
    if (!Number.isInteger(index) || index < 0 || index >= this.length) {
      throw new RangeError(`index ${index} out of bounds (length ${this.length})`);
    }
  }
}

const enumValues = <T extends Record<string, string>>(o: T) =>
  Object.values(o) as [T[keyof T], ...T[keyof T][]];

const timeSchema = z.object({
  hour: z.int().check(z.minimum(0), z.maximum(23)),
  minute: z.int().check(z.minimum(0), z.maximum(59)),
});

// serialize writes a text as '…' without escaping: an apostrophe before , ] or } passes for its end
// (X',note:'n). Refused without a migration, never seen in real data (user decision); another hash
// would break every link, catalog and refusal. A regex, so the JSON schema keeps the rule.
const HASH_SAFE = /^(?:[^']|'(?![,\]}]))*$/;

export function breaksHash(text: string): boolean {
  return !HASH_SAFE.test(text);
}

const hashSafe = z.regex(HASH_SAFE, { message: "no ' right before , ] or }" });

const slotShape = {
  professor: z._default(z.string().check(hashSafe), ""),
  location: z._default(z.string().check(hashSafe), ""),
  startTime: timeSchema,
  endTime: timeSchema,
};

const endsAfterStartCheck = z.refine<{ startTime: Time; endTime: Time }>(endsAfterStart, {
  message: "endTime must be after startTime",
  path: ["endTime"],
});

const isoDateSchema = z.iso.date();

function canonicalDates(dates: DatedSlot[]): DatedSlot[] {
  const unique = new Map(dates.map((slot) => [serialize(slot), slot]));
  return [...unique.entries()]
    .sort(([a], [b]) => (a < b ? -1 : a > b ? 1 : 0))
    .map(([, slot]) => slot);
}

export const repeatSchema: z.ZodMiniType<Repeat> = z.discriminatedUnion("type", [
  z.object({
    type: z.literal("I"),
    dates: z
      .array(z.object({ date: isoDateSchema, ...slotShape }).check(endsAfterStartCheck))
      .check(z.minLength(1), z.overwrite(canonicalDates)),
  }),
  z
    .object({
      type: z.enum(WEEKLY_REPEAT_TYPES),
      day: z.enum(enumValues(Day)),
      ...slotShape,
    })
    .check(endsAfterStartCheck),
]);

export const subjectSchema: z.ZodMiniType<Subject> = z.object({
  repeat: repeatSchema,
  name: z.string().check(z.minLength(1), hashSafe),
  kind: z.array(z.enum(enumValues(Kind))).check(z.minLength(1)),
  degreeProgram: z.optional(z.string().check(z.minLength(1), hashSafe)),
  group: z.optional(groupSchema),
  onDemand: z._default(z.boolean(), false),
  note: z.optional(z.string().check(hashSafe)),
});

export const subjectsFileSchema: z.ZodMiniType<Subject[]> = z.array(subjectSchema);

export const originSchema: z.ZodMiniType<SubjectsOrigin> = z.union([
  z.object({ kind: z.literal("catalog"), path: z.string().check(z.minLength(1)) }),
  z.object({ kind: z.literal("local") }),
]);
