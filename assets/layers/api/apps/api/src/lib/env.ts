import { z } from "zod";

/**
 * The one place this app reads its environment.
 *
 * - Validated with zod, lazily: `getEnv()` parses on first use and caches. Nothing
 *   reads `process.env` at import time, so a test or a script can import any module
 *   without a full environment.
 * - Optional by default: an integration's variables are optional here and asserted
 *   with `requireEnv()` at the call site that needs them, so the app boots in dev
 *   and test without every integration configured.
 * - `REQUIRED_IN_DEPLOY` turns "optional locally" into "crash at boot when deployed":
 *   a missing value fails the deploy's health check instead of the first request.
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
 * "Is this a deploy?" is answered by DEPLOYMENT_ENVIRONMENT, never NODE_ENV (which
 * is "production" for any optimised build, including one running on a laptop).
 */
export function isDeployedEnvironment(name: string | undefined): name is DeployedEnvironment {
	return DEPLOYED_ENVIRONMENTS.some((environment) => environment === name);
}

/** Safety gates fail CLOSED: anything that is not exactly "production" is not production. */
export function isProduction(name: string | undefined): boolean {
	return name === "production";
}

const baseSchema = z.object({
	NODE_ENV: z.enum(["development", "test", "production"]).default("development"),
	DEPLOYMENT_ENVIRONMENT: optionalString,
	/** Platforms set PORT. Locally it is unset (one shared .env.local serves every app), so the default is this project's derived port. */
	PORT: z.coerce.number().int().positive().default(__API_PORT__),
	/** Comma-separated list of browser origins allowed to call this API with credentials. */
	CORS_ORIGINS: optionalString,
	LOG_LEVEL: z.enum(["debug", "info", "warn", "error"]).default("info"),
	// scaffold:env-schema
});

const REQUIRED_IN_DEPLOY = [
	"CORS_ORIGINS",
	// scaffold:env-required-in-deploy
] as const satisfies readonly (keyof z.infer<typeof baseSchema>)[];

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
	throw new Error(`Invalid environment for api:\n${issues.join("\n")}`, { cause: result.error });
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
