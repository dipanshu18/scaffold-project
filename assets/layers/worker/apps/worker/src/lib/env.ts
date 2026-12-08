import { z } from "zod";

/**
 * The one place this app reads its environment.
 *
 * Same contract as apps/api: validated with zod, parsed LAZILY on first use, and
 * nothing reads `process.env` at import time. `REQUIRED_IN_DEPLOY` turns "optional
 * locally" into "crash at boot when deployed", so a worker deployed without Redis
 * fails its health check instead of idling silently forever.
 *
 * Adding a variable: add it here, to the root `.env.example`, and to this app's
 * `turbo.jsonc` `passThroughEnv` (turbo's strict env mode drops anything unlisted).
 */

/** An empty string counts as unset — `.env` files and CI both produce them. */
const optionalString = z
	.string()
	.optional()
	.transform((value) => (value === "" ? undefined : value));

const DEPLOYED_ENVIRONMENTS = ["production", "staging"] as const;
export type DeployedEnvironment = (typeof DEPLOYED_ENVIRONMENTS)[number];

/**
 * "Is this a deploy?" is answered by DEPLOYMENT_ENVIRONMENT, never NODE_ENV (which is
 * "production" for any optimised build, including one running on a laptop).
 */
export function isDeployedEnvironment(name: string | undefined): name is DeployedEnvironment {
	return DEPLOYED_ENVIRONMENTS.some((environment) => environment === name);
}

const baseSchema = z.object({
	NODE_ENV: z.enum(["development", "test", "production"]).default("development"),
	DEPLOYMENT_ENVIRONMENT: optionalString,
	/** Platforms set PORT. Locally it is unset, so the default is this project's derived port. */
	PORT: z.coerce.number().int().positive().default(__WORKER_PORT__),
	LOG_LEVEL: z.enum(["debug", "info", "warn", "error"]).default("info"),
	/**
	 * Unset is a normal LOCAL state: the worker boots with no workers so `bun run dev`
	 * works without Redis (see startWorkers). A deploy without it is refused below.
	 */
	REDIS_URL: optionalString,
});

const REQUIRED_IN_DEPLOY = ["REDIS_URL"] as const satisfies readonly (keyof z.infer<typeof baseSchema>)[];

const envSchema = baseSchema.superRefine((env, ctx) => {
	if (env.NODE_ENV === "test") return;
	if (!isDeployedEnvironment(env.DEPLOYMENT_ENVIRONMENT)) return;
	for (const key of REQUIRED_IN_DEPLOY) {
		if (!env[key]) {
			ctx.addIssue({ code: "custom", path: [key], message: `${key} is required when DEPLOYMENT_ENVIRONMENT is set` });
		}
	}
});

export type Env = z.infer<typeof envSchema>;

/** Exported for tests, which parse a plain record instead of the process environment. */
export function parseEnv(source: Record<string, string | undefined>): Env {
	const result = envSchema.safeParse(source);
	if (result.success) return result.data;
	const issues = result.error.issues.map((issue) => `  ${issue.path.join(".") || "(root)"}: ${issue.message}`);
	throw new Error(`Invalid environment for worker:\n${issues.join("\n")}`, { cause: result.error });
}

let cached: Env | undefined;

export function getEnv(): Env {
	cached ??= parseEnv(Bun.env);
	return cached;
}

/** Tests only. */
export function resetEnvCache(): void {
	cached = undefined;
}

/** For an optional variable a specific code path cannot run without. */
export function requireEnv<K extends keyof Env>(key: K): NonNullable<Env[K]> {
	const value = getEnv()[key];
	if (value === undefined || value === null) throw new Error(`Missing env variable: ${String(key)}`);
	return value as NonNullable<Env[K]>;
}
