import createReactQueryClient from "openapi-react-query";
import type { paths } from "../generated/openapi";
import type { ApiClient } from "./client";

/**
 * TanStack Query bindings over the typed client:
 *
 *   $api.useQuery("get", "/api/v1/notes", { params: { query: { page: 1 } } })
 *
 * Query keys are GENERATED as `[method, path, init]` — never hand-write one. Two
 * features that read the same endpoint then share one cache entry, and
 * `["get", "/api/v1/notes"]` is a prefix that invalidates every variant.
 */
export function createApiQueryClient(client: ApiClient) {
	return createReactQueryClient<paths>(client);
}

export type ApiQueryClient = ReturnType<typeof createApiQueryClient>;
