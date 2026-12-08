/**
 * PRODUCTION entry — what the compiled binary runs. Local dev runs `src/server.ts`
 * directly off `.env.local`.
 *
 * It exists as a separate file because static imports are hoisted: anything that
 * must happen BEFORE the app is evaluated has to live here, with the app imported
 * dynamically afterwards. That is where these go, in this order, as they are adopted:
 *
 *   - `<binary> migrate` → run database migrations and exit (the deploy's pre-step),
 *     so the migrator ships inside the same artifact as the code that needs the schema.
 *   - load secrets from the secret manager into process.env.
 *   - then `await import("./server")`.
 */
// scaffold:main-preboot
await import("./server");

export {};
