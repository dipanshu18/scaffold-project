# Database (@__SCOPE__/db)

Drizzle ORM + PostgreSQL: the schema, the services every app reads and writes through, migrations and seeds.

## Commands

```bash
bun run dev:services                          # local PostgreSQL (docker-compose.yml, port __PG_PORT__)
bun run db:generate                           # schema change → new SQL migration
bun run db:migrate                            # apply migrations to DATABASE_URL
bun run db:reset                              # LOCAL ONLY: drop everything, re-migrate
bun run db:seed:dev                           # idempotent development data
bun run test:integration   # include the real-PostgreSQL suites
```

## Entry points

| Import | What | Safe in a browser bundle |
|---|---|---|
| `@__SCOPE__/db/server` | `getDb()`, every service instance, error helpers | **no** — pulls in the Bun-only driver |
| `@__SCOPE__/db/pure` | `services/*.pure.ts` only: unions, labels, limits, stable error messages | yes |
| `@__SCOPE__/db/schema` | the tables (for drizzle-kit and typed joins) | no |
| `@__SCOPE__/db/migrate` | the migrator, for a service binary's `migrate` sub-command | no |

## Layout

```
drizzle.config.ts
migrations/                    # generated SQL + meta/ — committed, never edited once applied
scripts/migrate.ts reset.ts
src/
  client.ts                    # getDb(): lazy singleton; DrizzleDb / DrizzleTx / DrizzleExecutor
  errors.ts                    # dbErr(e): user-safe `error` + non-serialized `detail`
  schema/{domain}.schema.ts    # one domain per file; schema/index.ts is the one barrel
  services/{domain}.service.ts # Result-returning DB access
  services/{domain}.pure.ts    # browser-safe facts about the domain
  seed/dev.ts
  pure.ts  server.ts           # the entry points, explicit named re-exports
```

## Schema rules

- uuid primary key, `default(sql\`pg_catalog.gen_random_uuid()\`)`.
- The tenant scope column comes first and every service query filters on it.
- Enums are `text().$type<Union>()`, never `pgEnum`. The union is an `as const` tuple in the domain's `.pure.ts`, so clients import the same list.
- Soft delete is a `DELETED` status. Nothing issues a `DELETE` against a domain table.
- `created_at` / `updated_at` are `timestamptz`; `updated_at` uses `$onUpdate`.
- Uniqueness that ignores deleted rows is a partial unique index (`.where(sql\`status <> 'DELETED'\`)`).
- Names: `{table}_{cols}_idx`, `{table}_{cols}_uidx`, `{table}_{rule}_check`.
- Export `Foo = $inferSelect` and `NewFoo = $inferInsert` beside the table.

## Service rules

- **Never throw.** Every method returns `AsyncResult`; the catch returns `dbErr(e)`.
- **Scope first.** The first parameter is the tenant id and is in every `where`.
- **No zod here.** Input was validated at the API boundary; services take narrow, hand-written input types (never a whole `$inferInsert`).
- **Mutations run in a transaction.** A business rule that fails inside one throws a private `ServiceError` so the transaction rolls back, and is returned as `err(message)`.
- **Business-rule failures are exported constants** in the `.pure.ts` (`NOTE_TITLE_TAKEN`). The API matches on the constant to pick a 409; `errors.ts` maps the backing constraint to the same text so a race lands on the same answer.
- **"Not found" is `ok(null)`**, not an error.
- **Races are decided by the database**: a check-then-insert also catches the unique violation (`isPgUniqueViolation(e, ["…_uidx"])`); a conditional `UPDATE … WHERE status = 'PENDING'` returning no row means someone else won.

## Migrations

- `bun run db:generate` after every schema change — and once right after scaffolding: layers ship schema, never migrations, so the first migration is generated from whatever layers the repo has. Commit the SQL and `meta/` together.
- Never edit a migration that has been applied anywhere. Fix forward.
- A data backfill or an order-sensitive change is hand-written SQL appended under a `-- HAND-AUTHORED` banner, with comments saying why the order matters.
- Expand before contract: add the new column, deploy, backfill, switch readers, then drop the old one in a later release.
- Migrations run as the service's pre-deploy step (`<binary> migrate`), under an advisory lock so concurrent deploys queue.
- CI applies every migration to a fresh database, then regenerates and fails on any diff (schema/migration drift).

## Testing

- **Unit** (`*.service.test.ts`): no database. `spyOn(client, "getDb")` returns a fake query chain that captures the `where`; compile it with `new PgDialect().sqlToQuery(...)` and assert on the real SQL and params — scoping and soft-delete filters are asserted, not assumed.
- **Integration** (`*.integration.test.ts`): real PostgreSQL, skipped unless `RUN_INTEGRATION=1`. Each suite owns random scope ids, creates its own rows, and removes them in `afterAll`. Constraints, races and cross-tenant reads are tested here.
- **Contract** (`pure-entry.contract.test.ts`): a `.pure.ts` may import only other `.pure` files and allow-listed packages.

## Seeds

Idempotent, refuse a deployed environment, go through the services, and never invent a credential or an external-system identifier.
