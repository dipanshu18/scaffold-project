import type { ReportSweepPayload } from "@__SCOPE__/jobs/report-sweep";
import { createLogger } from "@__SCOPE__/logger";
import { type AsyncResult, ok } from "@__SCOPE__/types/result";
import type { Job } from "bullmq";
import { resultError } from "@/lib/job-error";

export type ReportSweepDeps = {
	/** Every tenant covered by a global sweep (no `tenantId` in the payload). */
	listTenantIds(): AsyncResult<string[]>;
	/** Refresh one tenant's reports; `null` means the tenant is gone, so nothing is wrong. */
	refreshTenantReports(tenantId: string): AsyncResult<{ reports: number } | null>;
};

/**
 * EXAMPLE collaborators. Replace them with the project's database services (or an
 * API call) once real data exists — the processor depends only on `ReportSweepDeps`,
 * so nothing else changes. Inert is the safe default: a worker booted before its data
 * layer exists processes nothing rather than inventing records.
 */
function defaultDeps(): ReportSweepDeps {
	return {
		listTenantIds: async () => ok([]),
		refreshTenantReports: async () => ok(null),
	};
}

const log = createLogger("report-sweep");

export type ReportSweepSummary =
	| { status: "swept"; tenants: number; reports: number }
	| { status: "skipped"; reason: "no-tenants" | "tenants-gone" };

/**
 * Throws to retry; returns a small summary for the dashboard. Idempotent by contract:
 * a replay re-reads the tenants and refreshes them again, so the downstream write must
 * be an upsert or a conditional update.
 */
export async function processReportSweep(
	job: Job<ReportSweepPayload>,
	deps: ReportSweepDeps = defaultDeps()
): Promise<ReportSweepSummary> {
	const tenants = job.data.tenantId === undefined ? await resolveTenantIds(deps) : [job.data.tenantId];
	if (tenants.length === 0) return { status: "skipped", reason: "no-tenants" };

	let swept = 0;
	let reports = 0;
	for (const tenantId of tenants) {
		const refreshed = await deps.refreshTenantReports(tenantId);
		if (!refreshed.success) throw resultError("refresh tenant reports", refreshed);
		if (!refreshed.data) continue; // deleted meanwhile: nothing to do, and not an error
		swept += 1;
		reports += refreshed.data.reports;
	}

	// Every tenant vanished between listing and refreshing: the sweep still succeeded.
	if (swept === 0) return { status: "skipped", reason: "tenants-gone" };

	log.info("report sweep finished", { jobId: job.id, tenants: swept, reports });
	return { status: "swept", tenants: swept, reports };
}

async function resolveTenantIds(deps: ReportSweepDeps): Promise<string[]> {
	const listed = await deps.listTenantIds();
	if (!listed.success) throw resultError("list tenants", listed);
	return listed.data;
}
