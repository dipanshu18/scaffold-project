/**
 * The real thing: MinIO from `bun run dev:services`, or the S3-compatible bucket a
 * provider gives the deploy. Skipped unless RUN_INTEGRATION=1 and S3_ENDPOINT is set.
 */
import { afterAll, beforeAll, describe, expect, test } from "bun:test";
import { type Bucket, bunObjectStore, createBucket } from "./bucket";
import { parseStorageEnv } from "./env";

const enabled = process.env.RUN_INTEGRATION === "1" && Boolean(process.env.S3_ENDPOINT);
const suite = enabled ? describe : describe.skip;

suite("storage integration", () => {
	let bucket: Bucket | null = null;
	const key = `files/integration/${crypto.randomUUID()}.txt`;

	beforeAll(() => {
		const env = parseStorageEnv(process.env);
		if (!env.success) throw new Error(`${env.error}${env.detail ? `: ${env.detail}` : ""}`);
		bucket = createBucket({ store: bunObjectStore(env.data) });
	});

	afterAll(async () => {
		await bucket?.remove(key);
	});

	test("stores, reads back, signs and deletes an object", async () => {
		if (!bucket) throw new Error("S3_ENDPOINT is set but no bucket was created");

		const put = await bucket.put(key, "hello", "text/plain");
		expect(put.success).toBe(true);
		expect(await bucket.exists(key)).toBe(true);

		const read = await bucket.get(key);
		if (!read.success) throw new Error(read.error);
		expect(await read.data.text()).toBe("hello");

		const url = bucket.downloadUrl(key, 60);
		if (!url.success) throw new Error(url.error);
		expect(url.data).toContain(key);

		expect((await bucket.remove(key)).success).toBe(true);
		expect(await bucket.exists(key)).toBe(false);
	});
});
