# Redis

One Redis instance serves queues, the cache and realtime fan-out. It is local
infrastructure only: `docker-compose.yml` runs it for development and CI, and a
deployed environment provides its own URL through `REDIS_URL`.

## Why one wrapper

`@__SCOPE__/redis` is the only module that imports the driver. Two settings have to be
identical everywhere, and both fail in ways that do not show up locally:

- **`family: 0`.** A platform's private network can be IPv6-only. ioredis defaults to
  IPv4, so a hand-built client connects to a local Docker Redis and fails every command
  once deployed.
- **The failure policy per use.** A queue connection must wait out a Redis restart and
  must pass `maxRetriesPerRequest: null` (BullMQ requires it for blocking reads); a cache
  must fail fast so the caller falls through to its loader.

`redis-construction.contract.test.ts` fails the build when a module outside
`packages/redis` imports `ioredis`.

## Profiles

| Profile  | Used by | Behaviour while Redis is unreachable |
| -------- | ------- | ------------------------------------ |
| `queue`  | BullMQ queues and workers | retries forever, commands wait |
| `pubsub` | Socket.IO adapter/emitter | retries forever, publishes are best-effort |
| `cache`  | cache-aside reads | fails fast: no offline queue, one retry, 2 s connect timeout |

Add a profile by extending `REDIS_PROFILES`. The `Record<RedisProfile, …>` table will not
compile until the new profile says how it fails.

## No connection at import time

`new IORedis()` dials immediately and keeps retrying, so a client held in module scope
keeps the whole process alive — including a test run or a build that merely imports the
module through a dependency. Build clients inside the function that uses them, behind a
lazy getter, and close them on shutdown:

```ts
const client = createRedisClient("cache"); // null when REDIS_URL is unset
...
await closeRedisClient(client); // bounded: disconnects if quit() does not answer
```

Libraries that mint their own connection (BullMQ, the Socket.IO adapter) take
`getRedisUrl()` and `profileOptions(profile)` instead.

## Local service

```bash
bun run dev:services        # docker compose up -d --wait
bun run dev:services:down
```

The compose service runs with `--maxmemory-policy noeviction`: BullMQ stores jobs as
ordinary keys and an eviction policy would silently delete queued work under memory
pressure. Cache entries carry a TTL, so they expire on their own.

## Testing

Unit tests never touch a server — `setRedisUrl(null)` forces "no Redis" and the wrapper
is exercised through fakes. `*.integration.test.ts` runs only with
`RUN_INTEGRATION=1` and a real `REDIS_URL`; `bun run test:integration` supplies both
against the compose stack, and CI's `redis-integration` job runs it against a service
container.
