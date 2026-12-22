import { jsonSchema, schemas } from "./schemas.mjs";

const which = process.argv[2];

let output;
if (which === undefined) {
  output = Object.fromEntries(
    Object.entries(schemas).map(([kind, [name]]) => [name, jsonSchema(kind)]),
  );
} else if (schemas[which]) {
  output = jsonSchema(which);
} else {
  process.stderr.write(
    `unknown schema "${which}", expected one of ${Object.keys(schemas).join(", ")}\n`,
  );
  process.exit(1);
}

process.stdout.write(JSON.stringify(output, null, 2) + "\n");
