import { describe, expect, test } from "bun:test";
import { type Bucket, type ObjectData, STORAGE_UNAVAILABLE } from "./bucket";
import { FILE_OUT_OF_SCOPE, createFilesBucket } from "./files.bucket";

function fakeBucket() {
	const puts: { key: string; data: ObjectData; contentType: string }[] = [];
	const reads: string[] = [];
	const removals: string[] = [];
	const bucket: Bucket = {
		put: async (key, data, contentType) => {
			puts.push({ key, data, contentType });
			return { success: true, data: { key, bytes: 7 } };
		},
		get: async (key) => {
			reads.push(key);
			return { success: true, data: new Blob(["x"]) };
		},
		remove: async (key) => {
			removals.push(key);
			return { success: true, data: undefined };
		},
		exists: async () => true,
		downloadUrl: (key, seconds) => ({ success: true, data: `GET ${key} ${seconds ?? "default"}` }),
		uploadUrl: (key, contentType, seconds) => ({ success: true, data: `PUT ${key} ${contentType} ${seconds ?? "default"}` }),
	};
	return { bucket, puts, reads, removals };
}

const scope = { tenantId: "ws_1", recordId: "rec_1" };

describe("createFilesBucket", () => {
	test("derives a key from the scope, the injected id and a closed extension table", async () => {
		const { bucket, puts } = fakeBucket();
		const files = createFilesBucket({ bucket, newId: () => "abc" });

		const result = await files.upload({ ...scope, contentType: "image/jpeg", data: "bytes" });
		expect(result).toEqual({ success: true, data: { key: "files/ws_1/rec_1/abc.jpg", bytes: 7 } });
		expect(puts[0]).toMatchObject({ key: "files/ws_1/rec_1/abc.jpg", contentType: "image/jpeg" });
	});

	test("an explicit id wins over the generator", async () => {
		const { bucket, puts } = fakeBucket();
		const files = createFilesBucket({ bucket, newId: () => "generated" });
		await files.upload({ ...scope, id: "explicit", contentType: "application/pdf", data: "pdf" });
		expect(puts[0]?.key).toBe("files/ws_1/rec_1/explicit.pdf");
	});

	test("an unknown content type stores as .bin, never the caller's filename", async () => {
		const { bucket, puts } = fakeBucket();
		const files = createFilesBucket({ bucket, newId: () => "abc" });
		await files.upload({ ...scope, contentType: "application/x-sh", data: "x" });
		expect(puts[0]?.key).toBe("files/ws_1/rec_1/abc.bin");
	});

	test("a key from another record or tenant is refused before any store call", async () => {
		const { bucket, reads, removals } = fakeBucket();
		const files = createFilesBucket({ bucket });

		for (const key of ["files/ws_2/rec_1/x.png", "files/ws_1/rec_2/x.png", "files/ws_1/rec_1/../rec_2/x.png"]) {
			const result = await files.download(key, scope);
			expect(result).toEqual({ success: false, error: FILE_OUT_OF_SCOPE });
		}
		expect(reads).toEqual([]);
		await files.remove("files/ws_2/rec_1/x.png", scope);
		expect(removals).toEqual([]);
	});

	test("an in-scope key reaches the bucket", async () => {
		const { bucket, reads } = fakeBucket();
		const files = createFilesBucket({ bucket });
		const result = await files.download("files/ws_1/rec_1/x.png", scope);
		expect(result.success).toBe(true);
		expect(reads).toEqual(["files/ws_1/rec_1/x.png"]);
	});

	test("presigned uploads return the key the browser must PUT to", () => {
		const { bucket } = fakeBucket();
		const files = createFilesBucket({ bucket, newId: () => "abc" });
		expect(files.uploadUrl({ ...scope, contentType: "image/png" }, 60)).toEqual({
			success: true,
			data: { key: "files/ws_1/rec_1/abc.png", url: "PUT files/ws_1/rec_1/abc.png image/png 60" },
		});
	});

	test("bucket failures pass through with the storage error", async () => {
		const failing: Bucket = {
			put: async () => ({ success: false, error: STORAGE_UNAVAILABLE }),
			get: async () => ({ success: false, error: STORAGE_UNAVAILABLE }),
			remove: async () => ({ success: false, error: STORAGE_UNAVAILABLE }),
			exists: async () => false,
			downloadUrl: () => ({ success: false, error: STORAGE_UNAVAILABLE }),
			uploadUrl: () => ({ success: false, error: STORAGE_UNAVAILABLE }),
		};
		const files = createFilesBucket({ bucket: failing });
		expect(await files.upload({ ...scope, contentType: "image/png", data: "x" })).toEqual({
			success: false,
			error: STORAGE_UNAVAILABLE,
		});
	});
});
