import { reportSweepQueue } from "@__SCOPE__/jobs/report-sweep";
import type { JobSchedulerTemplateOptions } from "bullmq";

/**
 * :15 past every hour, deliberately clear of the jobs that run on the hour. Cadences
 * are NAMED constants with a comment, never literals at the call site: two schedules
 * that collide serialize on the same Redis connection, and the reason somebody chose
 * :15 disappears the moment it is inlined.
 */
export const REPORT_SWEEP_SCHEDULE = "15 * * * *";

/** Scheduled runs are retained briefly so a failure can be inspected, not forever. */
export const SCHEDULER_JOB_RETENTION: JobSchedulerTemplateOptions = {
	removeOnComplete: 100,
	removeOnFail: 500,
};

/** Injected, so the whole schedule table is testable without Redis. */
export interface SchedulerDeps {
	upsertReportSweep(pattern: string, opts: JobSchedulerTemplateOptions): Promise<unknown>;
}

/**
 * `upsertJobScheduler` is IDEMPOTENT across restarts: calling it on every boot updates
 * the one scheduler instead of stacking a second copy of the same cadence.
 */
function defaultSchedulerDeps(): SchedulerDeps {
	return {
		upsertReportSweep: async (pattern, opts) => {
			const queue = reportSweepQueue.queue;
			if (!queue) return; // no Redis — startWorkers() never reaches this path
			return queue.upsertJobScheduler("report-sweep", { pattern }, { name: "sweep", data: {}, opts });
		},
	};
}

export async function registerRepeatableJobs(deps: SchedulerDeps = defaultSchedulerDeps()): Promise<void> {
	await deps.upsertReportSweep(REPORT_SWEEP_SCHEDULE, SCHEDULER_JOB_RETENTION);
}
