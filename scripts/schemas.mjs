import { createJiti } from "jiti";
import { z } from "zod";

const jiti = createJiti(import.meta.url);

const { subjectsFileSchema } = await jiti.import("../src/lib/primitives/subject.ts");
const { semesterDatesSchema, locationsSchema, degreeSchema } = await jiti.import(
  "../src/lib/primitives/meta.ts",
);
const { catalogIndexSchema } = await jiti.import("../src/lib/primitives/catalog.ts");

// "input": an uploaded file may leave out fields that have a default.
const options = { io: "input", target: "draft-2020-12" };

export const schemas = {
  timetable: ["Timetable", subjectsFileSchema],
  dates: ["SemesterDates", semesterDatesSchema],
  locations: ["Locations", locationsSchema],
  degree: ["Degree", degreeSchema],
  catalog: ["CatalogIndex", catalogIndexSchema],
};

export function jsonSchema(kind) {
  // The classic `z.toJSONSchema` reads zod/mini's schemas, too: they share the core.
  return z.toJSONSchema(schemas[kind][1], options);
}

export function schemaText(kind) {
  return JSON.stringify(jsonSchema(kind), null, 2) + "\n";
}
