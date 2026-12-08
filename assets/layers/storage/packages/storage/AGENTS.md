# Storage (@__SCOPE__/storage)

S3-compatible object storage over Bun's built-in `S3Client`: one configured bucket, key
conventions, presigned transfers and typed scopes. MinIO locally, any S3-compatible
bucket when deployed — the same code, because Bun issues path-style requests to a plain
endpoint URL.

## Commands

```bash
bun run --filter @__SCOPE__/storage test
bun run --filter @__SCOPE__/storage typecheck
RUN_INTEGRATION=1 S3_ENDPOINT=http://localhost:<port> S3_BUCKET=files \
  S3_ACCESS_KEY_ID=minioadmin S3_SECRET_ACCESS_KEY=minioadmin \
  bun run --filter @__SCOPE__/storage test:integration
```

`bun run dev:services` starts MinIO and creates the `files` bucket.

## Layout

```
src/
  env.ts           # parseStorageEnv(): zod at the app's boundary, Result
  keys.pure.ts     # objectKey / isKeyUnder / extensionFor / presignSeconds
  bucket.ts        # ObjectStore (Bun's client) + createBucket(): Result-returning operations
  files.bucket.ts  # files/{tenant}/{record}/ scopes, derived keys, scope authorization
  *.test.ts
  storage.integration.test.ts   # real MinIO, skipped unless RUN_INTEGRATION=1
```

## Usage

```ts
import { parseStorageEnv } from "@__SCOPE__/storage/env";
import { bunObjectStore, createBucket } from "@__SCOPE__/storage/bucket";
import { createFilesBucket } from "@__SCOPE__/storage/files";

const env = parseStorageEnv(process.env);
if (!env.success) throw new Error(env.error); // fail at boot, not at the first upload

const files = createFilesBucket({ bucket: createBucket({ store: bunObjectStore(env.data), logger }) });
const uploaded = await files.upload({ tenantId, recordId, contentType, data });
```

## Rules

- **Keys are derived, never invented.** `objectKey` validates every segment (ids the
  server minted, no traversal, no caller filenames), and `files.bucket.ts` builds
  `files/{tenant}/{record}/{id}.{ext}` with the extension from a CLOSED content-type
  table.
- **A key from a client is re-authorized.** Before downloading, deleting or signing a
  key a browser sent back, re-derive the caller's prefix and require `isKeyUnder`. This
  is the check that stops one tenant reading another's file.
- **Failures are `Result`.** `put`/`get`/`remove` return `err(STORAGE_UNAVAILABLE)` with
  the provider cause in `detail` (logs only). `exists` answers `false` on an outage —
  it means "can I show this file?".
- **Presigned URLs are bearer credentials.** Downloads default to 15 minutes and are
  capped at 7 days by `presignSeconds`. Prefer a presigned PUT for uploads so a large
  body never passes through the API.
- **Store E.164-style facts, not derived labels:** the object's display filename belongs
  in the database (and `Content-Disposition` at download), never in the key.
- **No `process.env` reads here.** The app parses env and injects it; that is also why a
  missing bucket can crash the boot.
- **No `console`.** Pass a logger into `createBucket`.

## Not wired

- **Public/CDN URLs.** Everything here is private by default. A public asset needs a
  deliberate ACL/CDN decision, not a looser default.
- **Multipart uploads.** Presigned PUT handles the sizes this template targets; a
  multi-gigabyte upload needs a multipart flow beside `files.bucket.ts`.
- **Lifecycle rules** (expiry, cold storage) — those live in the bucket's IaC, where the
  provider can enforce them.
