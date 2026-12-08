# Realtime (@__SCOPE__/realtime)

Typed Socket.IO over Bun's own engine, with an optional Redis adapter for more than one
replica and a publisher for processes that hold no sockets (a worker).

## Commands

```bash
bun run --filter @__SCOPE__/realtime test
bun run --filter @__SCOPE__/realtime typecheck
```

## Layout

```
src/
  events.ts   # browser-safe: payloads, SocketData, rooms.*
  server.ts   # createRealtime(): Socket.IO + Bun engine + auth middleware + optional adapter
  publish.ts  # createPublisher(): publish from a process with no sockets
```

The API side lives in `apps/api/src/realtime/index.ts` and is mounted through
`apps/api/src/lib/serve.ts` — `lib/serve.ts` is the one seam every `Bun.serve` option
goes through, so this layer adds `fetch`, `websocket` and the engine's limits there
without editing the request pipeline.

## Usage

```ts
// apps/api/src/realtime/index.ts (shipped with this layer)
const realtime = createRealtime({ authenticate, allowedOrigins, pubSub, logger });
Bun.serve({ port, ...serveOptions(app) }); // serveOptions returns the engine's fetch/websocket

// A worker, which has no sockets of its own:
const publisher = createPublisher(createRedisClient("pubsub"));
publisher?.notificationNew(userId, { id, kind });
```

The browser side imports `@__SCOPE__/realtime/events` for the event map and `rooms`.

## Rules

- **Authentication fails closed.** `authenticate` runs BEFORE the connection event and
  returns `null` to refuse. The shipped API factory refuses EVERY connection until you
  wire it to the same session lookup the HTTP guard uses. An id the client chose is
  self-issued identity; joining a room from it is a data leak.
- **Rooms are built by `rooms.user`/`rooms.organization`, never by hand.** A typo in a
  join or an emit is a silently undelivered event, and the id alphabet stops a room name
  from being forged. Joins use identity the server resolved at handshake.
- **The Redis adapter is optional, and its absence is only correct for one process.**
  With several API replicas an in-memory adapter drops whichever sockets are not
  connected to the emitting replica. The server logs which adapter it chose at boot.
- **Publishing is best effort and never throws.** The durable row already exists; a
  dropped event costs a stale badge until the client refetches on reconnect.
- **Payloads are minimal.** Enough to paint a toast or move a badge. REST stays
  authoritative and the client invalidates its cache to reconcile.
- **The event map is the contract.** Adding an event to `ServerToClientEvents` gives
  every producer and client the payload type; there is no untyped channel.
- **Nothing listens at import time**, and `apps/api` closes the server on SIGTERM after
  HTTP stops, so a rolling deploy drains sockets instead of cutting them.

## Not wired

- **A session store / auth library** — see `authenticate` above; this layer refuses
  connections until the app supplies it.
- **Client reconnect and backoff policy** — the client library owns it; the server is
  stateless between events.
- **Presence and delivery receipts** — add an event and a room-key helper when a product
  needs them; do not put per-socket mutable state in module scope.
