# Cache (@__SCOPE__/cache)

Cache-aside helpers over Redis. A cache here is **optional by contract**: if Redis is
down, slow or unset, every operation degrades to the caller's loader. It never turns a
read into an error and never fails a write that already happened.

## Commands

```bash
bun run --filter @__SCOPE__/cache test
bun run --filter @__SCOPE__/cache typecheck
RUN_INTEGRATION=1 REDIS_URL=redis://localhost:<port> \
  bun run --filter @__SCOPE__/cache test:integration
```

## Layout

```
src/
  cache.ts       # createCache(): key/read/write/drop/remember
  keys.pure.ts   # cacheKey(): namespace + validated segments
  ttl.pure.ts    # resolveTtl(): default 60 s, capped at one day
  *.test.ts
  cache.integration.test.ts   # real Redis, skipped unless RUN_INTEGRATION=1
```

## Usage

```ts
import { createRedisClient } from "@__SCOPE__/redis/client";
import { createCache } from "@__SCOPE__/cache/cache";

const store = createRedisClient("cache"); // null when REDIS_URL is unset
const cache = store ? createCache({ store, namespace: "invoice", logger }) : null;

const invoices = await cache?.remember(cache.key(orgId, "page", page), 60, () => load(orgId, page))
  ?? await load(orgId, page);
```

In practice the app builds the cache ONCE at its composition root and passes it down;
`null` means "no cache configured" and every call site falls through to its loader.

## Rules

- **Failures are swallowed and logged.** `read` returns `null`, `write` and `drop`
  resolve, and `remember` still returns the loaded value when the store write fails.
  Only a `load` failure propagates — that is the caller's failure channel.
- **Keys come from `cache.key(ids…)`.** Never build one by hand: the namespace makes
  "everything this subsystem owns" invalidatable, and id validation keeps a user-typed
  string out of a key. An invalid id throws — it is a programming error, not a miss.
- **Every entry has a TTL.** `resolveTtl` defaults to 60 s and caps at a day. A cache
  entry without an expiry is a second database with worse guarantees.
- **`null` is not cacheable.** A stored JSON `null` reads back as a miss; cache a
  wrapper object instead.
- **A stale value is a miss, not a crash.** Pass a parser (`read(key, parse)`) when the
  stored shape has changed across deploys; invalid JSON and a refused parse both miss.
- **No `process.env`.** The URL and the client are injected; the client is owned by the
  app and closed on shutdown.
- **No `console`.** Log through `@__SCOPE__/logger` — `createCache` takes one.

## Not wired

- **Invalidation by pattern** (`SCAN` + `DEL`). Deliberate: a pattern delete is a
  production footgun. Invalidate the specific keys a write affects.
- **Stampede protection** (a lock or single-flight around `load`). Add it at the call
  site when a cold key under load actually hurts; `remember` keeps the simple contract.
