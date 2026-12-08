import { describe, expect, test } from "bun:test";
import { createPublisher } from "./publish";

describe("createPublisher", () => {
	test("is null when Redis is not configured", () => {
		expect(createPublisher(null)).toBeNull();
	});
});
