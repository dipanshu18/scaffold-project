/**
 * The object-storage configuration, parsed at the app's boundary.
 *
 * A package never reads `process.env`, so this takes the record the app already has and
 * validates it. That is also the reason a missing bucket crashes at BOOT: a deploy that
 * discovers it cannot store a user's upload only when the user uploads is worse than one
 * that never goes live.
 */
import { errWithDetail, ok, type Result } from "@__SCOPE__/types/result";
import { z } from "zod";

export const storageEnvSchema = z.object({
	/** An S3-compatible endpoint: MinIO locally, the provider's URL when deployed. */
	S3_ENDPOINT: z.string().url(),
	S3_BUCKET: z.string().min(1),
	S3_ACCESS_KEY_ID: z.string().min(1),
	S3_SECRET_ACCESS_KEY: z.string().min(1),
	S3_REGION: z.string().min(1).default("us-east-1"),
});

export type StorageEnv = z.infer<typeof storageEnvSchema>;

export const INVALID_STORAGE_ENV = "Invalid object-storage configuration";

/** `detail` names the offending variables (never their values) so a boot failure is actionable. */
export function parseStorageEnv(source: Record<string, string | undefined>): Result<StorageEnv> {
	const parsed = storageEnvSchema.safeParse(source);
	if (!parsed.success) {
		const paths = [...new Set(parsed.error.issues.map((issue) => issue.path.join(".")))].join(", ");
		return errWithDetail(INVALID_STORAGE_ENV, `check: ${paths}`);
	}
	return ok(parsed.data);
}
