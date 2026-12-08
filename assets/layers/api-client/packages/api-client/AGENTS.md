# API Client (@__SCOPE__/api-client)

The typed client for the API, generated from its OpenAPI spec. Web and mobile apps talk to the backend through this package and nothing else, so a contract change is a type error at every call site.

## Commands

```bash
bun run --filter @__SCOPE__/api openapi:dump      # 1. write generated/openapi-schema.json from the API, in-process
bun run --filter @__SCOPE__/api-client generate   # 2. regenerate generated/openapi.d.ts from it
```

## Layout

```
generated/openapi-schema.json   # the spec snapshot — COMMITTED
generated/openapi.d.ts          # types generated from it — COMMITTED, never hand-edited
scripts/generate.ts
src/client.ts                   # createApiClient(config)        → openapi-fetch
src/query.ts                    # createApiQueryClient(client)   → openapi-react-query
```

## Usage

```ts
import { createApiClient } from "@__SCOPE__/api-client/client";
import { createApiQueryClient } from "@__SCOPE__/api-client/query";
import type { paths } from "@__SCOPE__/api-client/types";

const client = createApiClient({ baseUrl, credentials: "include" });
const $api = createApiQueryClient(client);

$api.useQuery("get", "/api/v1/notes", { params: { query: { page: 1 } } });

type NotesPage = paths["/api/v1/notes"]["get"]["responses"]["200"]["content"]["application/json"];
```

## Rules

- **Never restate a request or response type.** Derive it from `paths[...]`. If the type is wrong, the API's schema is wrong: fix it there and regenerate.
- **Never cast a body `as never`.** A body the client cannot type means the route is missing `detail.requestBody: jsonBody(schema)`.
- **Both generated files are committed**, so a contract change is reviewable as a diff.
- **Nothing here reads an environment.** `baseUrl`, `fetch`, headers and credentials are injected by the app.
- **Query keys are generated** (`[method, path, init]`). Never hand-write one.
