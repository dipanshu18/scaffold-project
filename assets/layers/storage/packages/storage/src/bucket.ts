import { S3Client } from "bun";
import type { Logger } from "@__SCOPE__/logger";
import { type AsyncResult, err, errWithDetail, ok, type Result } from "@__SCOPE__/types/result";
import type { StorageEnv } from "./env";
import { presignSeconds } from "./keys.pure";

/** The shapes Bun's S3 writer accepts that a request can produce. */
export type ObjectData = string | Uint8Array | ArrayBuffer | Blob;

/**
 * The operations this layer needs from an object store. Structural so a test can pass a
 * Map-based fake, and so swapping Bun's client for a provider SDK is one file.
 */
export type ObjectStore = {
	write(key: string, data: ObjectData, options?: { type?: string }): Promise<number>;
	read(key: string): Promise<Blob>;
	remove(key: string): Promise<void>;
	exists(key: string): Promise<boolean>;
	presign(key: string, options: { expiresIn: number; method: "GET" | "PUT"; type?: string }): string;
};

/**
 * Bun's `S3Client`, configured from validated env. Construct it at the composition root:
 * it holds credentials, and nothing here should be built at import time.
 *
 * The same code talks to MinIO locally and to any S3-compatible bucket deployed, because
 * Bun's client uses path-style requests and a plain endpoint URL.
 */
export function bunObjectStore(env: StorageEnv): ObjectStore {
	const client = new S3Client({
		endpoint: env.S3_ENDPOINT,
		bucket: env.S3_BUCKET,
		accessKeyId: env.S3_ACCESS_KEY_ID,
		secretAccessKey: env.S3_SECRET_ACCESS_KEY,
		region: env.S3_REGION,
	});
	return {
		write: (key, data, options) => client.write(key, data, options),
		read: async (key) => client.file(key),
		remove: (key) => client.delete(key),
		exists: (key) => client.file(key).exists(),
		presign: (key, options) => client.presign(key, options),
	};
}

export const STORAGE_UNAVAILABLE = "Object storage is unavailable";

export type Bucket = {
	/** Store an object. `contentType` is required: an untyped object downloads as a file. */
	put(key: string, data: ObjectData, contentType: string): AsyncResult<{ key: string; bytes: number }>;
	/** Read it back. The returned Blob streams; the body is only fetched when it is read. */
	get(key: string): AsyncResult<Blob>;
	remove(key: string): AsyncResult<void>;
	/** `false` on a miss AND on an outage — this answers "can I show the file?", not "is storage up?". */
	exists(key: string): Promise<boolean>;
	/** A short-lived bearer URL for a browser download. */
	downloadUrl(key: string, requestedSeconds?: number): Result<string>;
	/** A short-lived URL a browser PUTs to, so an upload never passes through the API. */
	uploadUrl(key: string, contentType: string, requestedSeconds?: number): Result<string>;
};

export type BucketOptions = { store: ObjectStore; logger?: Logger };

/**
 * Failures come back as `Result`, exactly once: a caller that wants an HTTP status maps
 * it at the route, and a queue that wants a retry throws it. The provider's message
 * lives in `detail` for logs, never in the user-facing `error`.
 */
export function createBucket({ store, logger }: BucketOptions): Bucket {
	const failure = (operation: string, key: string, error: unknown): string => {
		const detail = error instanceof Error ? error.message : String(error);
		logger?.error("object storage request failed", { operation, key, cause: detail });
		return detail;
	};

	return {
		async put(key, data, contentType) {
			try {
				const bytes = await store.write(key, data, { type: contentType });
				logger?.info("object stored", { key, bytes });
				return ok({ key, bytes });
			} catch (error) {
				return errWithDetail(STORAGE_UNAVAILABLE, failure("put", key, error));
			}
		},

		async get(key) {
			try {
				return ok(await store.read(key));
			} catch (error) {
				return errWithDetail(STORAGE_UNAVAILABLE, failure("get", key, error));
			}
		},

		async remove(key) {
			try {
				await store.remove(key);
				return ok(undefined);
			} catch (error) {
				return errWithDetail(STORAGE_UNAVAILABLE, failure("remove", key, error));
			}
		},

		async exists(key) {
			try {
				return await store.exists(key);
			} catch (error) {
				failure("exists", key, error);
				return false;
			}
		},

		downloadUrl(key, requestedSeconds) {
			try {
				return ok(store.presign(key, { method: "GET", expiresIn: presignSeconds(requestedSeconds) }));
			} catch {
				return err(STORAGE_UNAVAILABLE);
			}
		},

		uploadUrl(key, contentType, requestedSeconds) {
			try {
				return ok(
					store.presign(key, {
						method: "PUT",
						type: contentType,
						expiresIn: presignSeconds(requestedSeconds),
					})
				);
			} catch {
				return err(STORAGE_UNAVAILABLE);
			}
		},
	};
}
