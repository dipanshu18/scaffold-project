import { describe, expect, test } from "bun:test";
import type { JobSchedulerTemplateOptions } from "bullmq";
import {
	REPORT_SWEEP_SCHEDULE,
	registerRepeatableJobs,
	SCHEDULER_JOB_RETENTION,
	type SchedulerDeps,
} from "./scheduler";

describe("registerRepeatableJobs", () => {
	test("registers every cadence with its retention", async () => {
		const calls: { pattern: string; opts: JobSchedulerTemplateOptions }[] = [];
		const deps: SchedulerDeps = {
			upsertReportSweep: async (pattern, opts) => {
				calls.push({ pattern, opts });
			},
		};

		await registerRepeatableJobs(deps);

		expect(calls).toEqual([{ pattern: REPORT_SWEEP_SCHEDULE, opts: SCHEDULER_JOB_RETENTION }]);
	});

	test("the sweep is offset from the top of the hour", () => {
		expect(REPORT_SWEEP_SCHEDULE).toBe("15 * * * *");
	});
});
