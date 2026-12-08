import type { Job, JobsOptions } from "bullmq";
import { jobId } from "./job-id.pure";
import { DEFAULT_RETRY, defineQueue, QUEUE } from "./queues";

/**
 * Refresh the reports of one tenant, or of every tenant when `tenantId` is absent
 * (which is how the scheduled sweep runs).
 *
 * Ids only — never a report record: the processor re-reads current state, so a job
 * that runs minutes late acts on the truth rather than on a snapshot.
 */
export type ReportSweepPayload = { tenantId?: string };

export const reportSweepQueue = defineQueue<ReportSweepPayload>(QUEUE.reportSweep);

/**
 * The ONE enqueue helper for this queue, so no call site can get the policy wrong.
 *
 * `deduplication` collapses a duplicate trigger while one is pending, and
 * `keepLastIfActive` keeps ONE trailing catch-up when a second trigger arrives during
 * a run rather than dropping it. Deliberately NOT a deterministic `jobId`: a `Queue.add`
 * with an existing id is a silent no-op forever, so a later repair enqueue would report
 * success while queueing nothing. The id components are encoded by `jobId()` because
 * BullMQ reserves `:` in its Redis keys.
 */
export function enqueueReportSweep(payload: ReportSweepPayload): Promise<Job<ReportSweepPayload>> {
	const opts: JobsOptions = {
		...DEFAULT_RETRY,
		deduplication: { id: jobId("report-sweep", payload.tenantId ?? "all"), keepLastIfActive: true },
	};
	return reportSweepQueue.enqueue("sweep", payload, opts);
}
