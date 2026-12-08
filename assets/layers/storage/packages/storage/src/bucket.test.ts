import { describe, expect, test } from "bun:test";
import type { Logger, LogContext } from "@__SCOPE__/logger";
import { type ObjectStore, createBucket, STORAGE_UNAVAILABLE } from "./bucket";

type PresignCall = { key: string; expiresIn: number; method: "GET" | "PUT"; type?: string };

function fakeStore(failing: Set<string> = new Set()) {
	const calls = { write: [] as { key: string; type: string | undefined }[], read: [] as string[], remove: [] as string[] };
	const presigns: PresignCall[] = [];
	const guard = (operation: string): void => {
		if (failing.has(operation)) throw new Error(`${operation} failed at the provider`);
	};
	const store: ObjectStore = {
		write: async (key, _data, options) => {
			calls.write.push({ key, type: options?.type });
			guard("write");
			return 42;
		},
		read: async (key) => {
			calls.read.push(key);
			guard("read");
			return new Blob(["hello"]);
		},
		remove: async (key) => {
			calls.remove.push(key);
			guard("remove");
		},
		exists: async () => {
			guard("exists");
			return true;
		},
		presign: (key, options) => {
			presigns.push({ key, ...options });
			guard("presign");
			return `https://signed.example/${key}`;
		},
	};
	return { store, calls, presigns };
}

function fakeLogger() {
	const lines: { level: string; message: string; context?: LogContext }[] = [];
	const noop = (): void => undefined;
	const logger: Logger = {
		debug: noop,
		info: (message, context) => void lines.push({ level: "info", message, context }),
		warn: (message, context) => void lines.push({ level: "warn", message, context }),
		error: (message, context) => void lines.push({ level: "error", message, context }),
	};
	return { logger, lines };
}

describe("createBucket", () => {
	test("put stores the content type and reports the bytes", async () => {
		const { store, calls } = fakeStore();
		const { logger, lines } = fakeLogger();
		const bucket = createBucket({ store, logger });

		expect(await bucket.put("files/a.txt", "hello", "text/plain")).toEqual({
			success: true,
			data: { key: "files/a.txt", bytes: 42 },
		});
		expect(calls.write[0]).toEqual({ key: "files/a.txt", type: "text/plain" });
		expect(lines[0]).toMatchObject({ level: "info", message: "object stored" });
	});

	test("a provider failure is a Result with the cause in detail, never a throw", async () => {
		const { store } = fakeStore(new Set(["write"]));
		const { logger } = fakeLogger();
		const bucket = createBucket({ store, logger });

		const result = await bucket.put("files/a.txt", "hello", "text/plain");
		expect(result.success).toBe(false);
		if (result.success) return;
		expect(result.error).toBe(STORAGE_UNAVAILABLE);
		expect(result.detail).toContain("write failed at the provider");
	});

	test("get reads, remove deletes", async () => {
		const { store, calls } = fakeStore();
		const bucket = createBucket({ store });

		const read = await bucket.get("files/a.txt");
		expect(read.success).toBe(true);
		expect(calls.read).toEqual(["files/a.txt"]);

		expect(await bucket.remove("files/a.txt")).toEqual({ success: true, data: undefined });
		expect(calls.remove).toEqual(["files/a.txt"]);
	});

	test("exists answers false on an outage: it means 'can I show the file?'", async () => {
		const { store } = fakeStore(new Set(["exists"]));
		const bucket = createBucket({ store });
		expect(await bucket.exists("files/a.txt")).toBe(false);
	});

	test("presigned URLs carry the clamped lifetime and the right method", () => {
		const { store, presigns } = fakeStore();
		const bucket = createBucket({ store });

		expect(bucket.downloadUrl("files/a.txt").success).toBe(true);
		expect(bucket.uploadUrl("files/a.txt", "text/plain", 90).success).toBe(true);
		expect(presigns[0]).toMatchObject({ key: "files/a.txt", method: "GET", expiresIn: 900 });
		expect(presigns[1]).toMatchObject({ key: "files/a.txt", method: "PUT", type: "text/plain", expiresIn: 90 });
	});
});
