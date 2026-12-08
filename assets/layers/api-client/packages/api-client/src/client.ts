import createClient from "openapi-fetch";
import type { paths } from "../generated/openapi";

/**
 * Everything is INJECTED — this package never reads an environment. The app that
 * constructs the client knows its base URL, how it authenticates, and which `fetch`
 * to use (a cookie-forwarding one during SSR, a native one on mobile, a fake in tests).
 */
export interface ApiClientConfig {
	baseUrl: string;
	headers?: Record<string, string>;
	fetch?: (input: Request) => Promise<Response>;
	credentials?: "include" | "omit" | "same-origin";
}

export function createApiClient(config: ApiClientConfig) {
	return createClient<paths>({
		baseUrl: config.baseUrl.replace(/\/$/, ""),
		headers: config.headers,
		fetch: config.fetch,
		credentials: config.credentials,
	});
}

export type ApiClient = ReturnType<typeof createApiClient>;
export type { paths };
