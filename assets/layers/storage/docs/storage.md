# Object storage

`@__SCOPE__/storage` wraps Bun's built-in `S3Client` so the app talks to one bucket
through `Result`-returning operations, with keys the server derives.

## Local and deployed are the same code

Bun's client issues path-style requests to a plain endpoint URL, so the same binary
talks to MinIO in development (`docker-compose.yml`, bucket `files`, console at the
`S3_CONSOLE_PORT`) and to any S3-compatible provider when deployed. Nothing branches on
the environment; only `S3_*` env changes.

The MinIO healthcheck creates every local bucket (one `mc mb -p`, idempotent), so
`docker compose up --wait` — what `bun run dev` uses — only reports healthy once the
bucket exists. When you add a bucket, add it there and to the deploy IaC in the same change.

## Keys

```
files/{tenantId}/{recordId}/{objectId}.{ext}
```

- The tenant is first, so "everything this tenant owns" is one prefix — a listing, an
  export or a deletion request is one call.
- Segments are ids the server minted. The display filename lives in the database, not
  the key; a caller-supplied name would be a traversal and an encoding problem.
- The extension comes from a closed content-type table (`extensionFor`); an unknown type
  stores as `.bin`.

`isKeyUnder(key, prefix)` is the authorization check for a key that comes BACK from a
client ("attach the file I just uploaded"): re-derive the caller's prefix, then require
it. Skipping it is the classic cross-tenant file-read bug.

## Upload and download flows

| Flow | Call | Why |
| --- | --- | --- |
| Small body through the API | `bucket.put(key, data, contentType)` | the route already has the bytes |
| Large body direct from the browser | `files.uploadUrl(...)` → browser PUTs → API records `key` | the payload never passes through the API |
| Download | `bucket.downloadUrl(key)` (15 min, max 7 days) | a short-lived bearer URL, no public bucket |
| Delete | `bucket.remove(key)` | an idempotent delete; a missing key is already the desired state |

## Failure behaviour

`put`/`get`/`remove` return `err(STORAGE_UNAVAILABLE)` with the provider's message in
`detail` (logged, never returned to the user). `exists` returns `false` on an outage:
callers use it to decide whether to render a file, not to health-check the provider.

## Testing

Unit tests inject an `ObjectStore` fake — no server. `storage.integration.test.ts` runs
against real MinIO only with `RUN_INTEGRATION=1` and the `S3_*` variables, which is what
`bun run test:integration` supplies after `bun run dev:services`.
