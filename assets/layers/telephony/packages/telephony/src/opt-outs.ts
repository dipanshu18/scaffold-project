import { type AsyncResult, ok } from "@__SCOPE__/types/result";
import { isLocalEnvironment } from "./environment.pure";

/**
 * Who has said STOP. Keyed by E.164. A real store is a durable table (with when and how
 * each change arrived, for an audit); the messenger only needs these three calls.
 *
 * Every method returns a `Result`: the messenger FAILS CLOSED on a lookup error, because
 * an unknown opt-out state is not permission to text someone.
 */
export type OptOutStore = {
	isOptedOut(phone: string): AsyncResult<boolean>;
	optOut(phone: string): AsyncResult<void>;
	optIn(phone: string): AsyncResult<void>;
};

export type MemoryOptOutStore = OptOutStore & {
	/** Tests only. */
	clear(): void;
};

/**
 * STAND-IN for a durable store, for local work and tests. It forgets every STOP on
 * restart — in a deploy that means texting people who opted out — so, like the console
 * transport, it refuses to exist outside a local environment. Replace it with a
 * database-backed store before deploying.
 */
export function createMemoryOptOutStore(options: { environment: string | undefined }): MemoryOptOutStore {
	if (!isLocalEnvironment(options.environment)) {
		throw new Error(
			`The memory opt-out store is local-only (DEPLOYMENT_ENVIRONMENT="${options.environment}"). Wire a durable OptOutStore.`
		);
	}
	const optedOut = new Set<string>();
	return {
		isOptedOut: async (phone) => ok(optedOut.has(phone)),
		optOut: async (phone) => {
			optedOut.add(phone);
			return ok(undefined);
		},
		optIn: async (phone) => {
			optedOut.delete(phone);
			return ok(undefined);
		},
		clear: () => optedOut.clear(),
	};
}
