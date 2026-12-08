# Redis (@__SCOPE__/redis)

The one place a Redis connection is configured. Queues, the cache, realtime fan-out and
anything added later get their client and options from here, so a setting that only
matters on the deploy network cannot drift between them.

## Commands

```bash
bun run --filter @__SCOPE__/redis test
bun run --filter @__SCOPE__/redis typecheck
RUN_INTEGRATION=1 REDIS_URL=redis://localhost:<port> \
  bun run --filter @__SCOPE__/redis test:integration
```

`bun run dev:services` (repo root) starts the compose Redis the integration suite uses.

## Layout

```
src/
  connection.ts   # REDIS_PROFILES, profileOptions(), getRedisUrl()/hasRedis()/setRedisUrl()
  client.ts       # createRedisClient(profile) / closeRedisClient(client)
  connection.test.ts
  client.test.ts
  client.integration.test.ts        # real Redis, skipped unless RUN_INTEGRATION=1
  redis-construction.contract.test.ts  # no ioredis import outside this package
```

## Usage

```ts
import { createRedisClient, closeRedisClient } from "@__SCOPE__/redis/client";

const client = createRedisClient("cache"); // null when REDIS_URL is unset
if (!client) return loadFromSource();      // the cache simply misses

// ...on shutdown, and never at module scope:
await closeRedisClient(client);
```

Libraries that mint their own connections (BullMQ, the Socket.IO adapter) take the URL
and options instead:

```ts
import { getRedisUrl, profileOptions } from "@__SCOPE__/redis/connection";

if (getRedisUrl()) new Queue(name, { connection: { url: getRedisUrl(), ...profileOptions("queue") } });
```

## Profiles — the failure policy

`queue` and `pubsub` keep retrying (`maxRetriesPerRequest: null`, which BullMQ requires
for its blocking connections); `cache` fails fast (`enableOfflineQueue: false`, one
retry, a 2 s connect timeout) so a caller falls through to its loader instead of
waiting. Every profile shares `family: 0`, which also resolves AAAA records: a
platform's private network can be IPv6-only, where ioredis's IPv4 default connects
locally and fails every command once deployed.

Add a profile by extending `REDIS_PROFILES`; the `Record<RedisProfile, …>` table will
not compile until the new member has decided how it fails.

## Rules

- **No `process.env` read anywhere else, and no client at module scope.** `new
  IORedis()` dials immediately and retries forever, so a module-scope client keeps any
  process that merely imports the module alive — a frontend build or a test run. Build
  clients inside the function that needs them.
- **A caller owns its client** and closes it (`await closeRedisClient(client)`) on
  shutdown. `closeRedisClient` is bounded: `quit()` against a dead server would
  otherwise wait out the reconnect loop.
- **`REDIS_URL` unset is a normal state**, not an error: `createRedisClient` returns
  `null` and `hasRedis()` answers the question without opening anything. The caller
  that cannot work without Redis says so itself.
- **No `console`.** Log through `@__SCOPE__/logger` and log ids/counts only.
- **Only this package imports `ioredis`.** `redis-construction.contract.test.ts` fails
  the build otherwise; use `@__SCOPE__/redis/client` or `@__SCOPE__/redis/connection`.

## Not wired

- **TLS and auth options** — a managed Redis that needs them adds them to
  `SHARED_OPTIONS` here, once, so every profile inherits them.
- **Cluster/Sentinel** — `createRedisClient` builds a single client; those topologies
  need their own factory beside it.
