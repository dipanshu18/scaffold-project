// The one barrel in the package, and a deliberate exception: drizzle-kit and
// `drizzle({ schema })` both need every table reachable from a single module.
export * from "./note.schema";
// scaffold:schema-exports
