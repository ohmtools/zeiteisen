import * as z from "zod/mini";

export type CatalogLocation = {
  code: string;
  name?: string;
  mapsUrl?: string;
  siteUrl?: string;
};

export type Locations = {
  locations: CatalogLocation[];
};

export type SubjectInformation = {
  name: Localized;
  sws: SWS;
  lp?: number;
  code: string;
  description: Localized;
  test: Localized;
};

// "Semesterwochenstunden": hours per week over one semester.
export type SWS = {
  lecture: number;
  exercise: number;
  laboratory: number;
};

export type Degree = {
  subjects: SubjectInformation[];
};

export type Localized = {
  de: string;
  en: string;
};

// Every date in this file is ISO YYYY-MM-DD, and an end date is included.
export type GlobalEvent = {
  title: Localized;
  startDate: string;
  endDate?: string;
  noLectures: boolean;
  description?: Localized;
};

export type SemesterDates = {
  year: number;
  lectureStart: string;
  lectureEnd: string;
  events: GlobalEvent[];
};

export const localizedSchema = z.object({
  de: z.string().check(z.minLength(1)),
  en: z.string().check(z.minLength(1)),
}) satisfies z.ZodMiniType<Localized>;

const isoDate = z.iso.date();

const globalEventSchema: z.ZodMiniType<GlobalEvent> = z.object({
  title: localizedSchema,
  startDate: isoDate,
  endDate: z.optional(isoDate),
  noLectures: z._default(z.boolean(), false),
  description: z.optional(localizedSchema),
});

export const semesterDatesSchema: z.ZodMiniType<SemesterDates> = z
  .object({
    year: z.int().check(z.minimum(1900), z.maximum(2999)),
    lectureStart: isoDate,
    lectureEnd: isoDate,
    events: z._default(z.array(globalEventSchema), []),
  })
  .check(
    // Inverted, the week view would hide every weekly class while the export read it as no dates.
    z.refine((dates) => dates.lectureStart <= dates.lectureEnd, {
      message: "lectureEnd must not be before lectureStart",
      path: ["lectureEnd"],
    }),
  );

const webUrl = z.url({ protocol: /^https?$/ });

const locationSchema: z.ZodMiniType<CatalogLocation> = z.object({
  code: z.string().check(z.minLength(1)),
  name: z.optional(z.string()),
  mapsUrl: z.optional(webUrl),
  siteUrl: z.optional(webUrl),
});

export const locationsSchema: z.ZodMiniType<Locations> = z.object({
  locations: z._default(z.array(locationSchema), []),
});

const swsSchema: z.ZodMiniType<SWS> = z.object({
  lecture: z.number().check(z.minimum(0)),
  exercise: z.number().check(z.minimum(0)),
  laboratory: z.number().check(z.minimum(0)),
});

const subjectInformationSchema: z.ZodMiniType<SubjectInformation> = z.object({
  name: localizedSchema,
  sws: swsSchema,
  lp: z.optional(z.number().check(z.minimum(0))),
  code: z.string().check(z.minLength(1)),
  description: localizedSchema,
  test: localizedSchema,
});

export const degreeSchema: z.ZodMiniType<Degree> = z.object({
  subjects: z._default(z.array(subjectInformationSchema), []),
});
