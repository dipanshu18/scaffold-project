# Cache

`@__SCOPE__/cache` is a thin cache-aside layer over the Redis client from
`@__SCOPE__/redis`. It adds three things a bare `GET`/`SET` does not: key conventions,
TTL policy, and a failure contract.

## The failure contract

A cache is an optimization, so its failure must never become the request's failure:

| Operation | Redis unreachable | Value invalid |
| --- | --- | --- |
| `read` | `null` (miss), warn | `null` (miss) |
| `write` | resolve, warn | — |
| `drop` | resolve, warn | — |
| `remember` | load, return the value, warn on the failed write | load |
| `remember`'s `load` | **throws** — the caller owns it | — |

That is why none of these return `Result`: there is nothing for a caller to handle, and
a `Result` would tempt one into failing a request over a cache.

## Keys

`cache.key(orgId, "page", page)` builds `invoice:acme:page:2` from the cache's namespace
plus validated segments. The namespace is the subsystem, so a reviewable list of keys —
or a lifecycle rule — can target everything one subsystem owns. Segments are ids the
server minted: a colon, a slash, whitespace or `..` is refused rather than escaped.

## TTL

`resolveTtl` gives a missing or non-positive lifetime the 60-second default and caps
anything longer at a day. The compose Redis runs `noeviction` because BullMQ stores
queues in the same instance; TTLs are what keep the cache from growing without bound.

## What it deliberately does not do

- **Pattern invalidation.** A `SCAN` + `DEL` across a namespace is an unbounded
  production operation. Invalidate the keys a write actually affects.
- **Stampede protection.** Two cold requests load twice. Add a single-flight lock at
  the call site if that cost ever matters; the package keeps the simple contract.
- **Serialization beyond JSON.** A value that needs a custom encoding should store the
  encoded form and decode it in the caller, where the schema lives.
