import { describe, expect, test } from "bun:test";
import { createMemoryOptOutStore } from "./opt-outs";

describe("memory opt-out store", () => {
	test("records STOP and START", async () => {
		const store = createMemoryOptOutStore({ environment: undefined });
		expect(await store.isOptedOut("+14155552671")).toEqual({ success: true, data: false });
		await store.optOut("+14155552671");
		expect(await store.isOptedOut("+14155552671")).toEqual({ success: true, data: true });
		await store.optIn("+14155552671");
		expect(await store.isOptedOut("+14155552671")).toEqual({ success: true, data: false });
	});

	test("refuses to exist outside a local environment, where forgetting a STOP texts the person again", () => {
		for (const environment of ["production", "staging", "preview"]) {
			expect(() => createMemoryOptOutStore({ environment })).toThrow(/local-only/);
		}
	});
});
