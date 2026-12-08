import { describe, expect, test } from "bun:test";
import type { ReportSweepPayload } from "@__SCOPE__/jobs/report-sweep";
import { err, ok } from "@__SCOPE__/types/result";
import type { Job } from "bullmq";
import { processReportSweep, type ReportSweepDeps } from "./report-sweep";

function job(data: ReportSweepPayload): Job<ReportSweepPayload> {
	return { id: "job-1", data, attemptsMade: 0 } as unknown as Job<ReportSweepPayload>;
}

function deps(overrides: Partial<ReportSweepDeps> = {}): ReportSweepDeps {
	return {
		listTenantIds: async () => ok(["tenant-1", "tenant-2"]),
		refreshTenantReports: async () => ok({ reports: 3 }),
		...overrides,
	};
}

describe("processReportSweep", () => {
	test("a global sweep refreshes every tenant and sums the reports", async () => {
		const refreshed: string[] = [];
		const summary = await processReportSweep(
			job({}),
			deps({
				refreshTenantReports: async (tenantId) => {
					refreshed.push(tenantId);
					return ok({ reports: 2 });
				},
			})
		);

		expect(refreshed).toEqual(["tenant-1", "tenant-2"]);
		expect(summary).toEqual({ status: "swept", tenants: 2, reports: 4 });
	});

	test("a targeted sweep refreshes only that tenant", async () => {
		const refreshed: string[] = [];
		const summary = await processReportSweep(
			job({ tenantId: "tenant-9" }),
			deps({
				refreshTenantReports: async (tenantId) => {
					refreshed.push(tenantId);
					return ok({ reports: 1 });
				},
			})
		);

		expect(refreshed).toEqual(["tenant-9"]);
		expect(summary).toEqual({ status: "swept", tenants: 1, reports: 1 });
	});

	test("a deleted tenant is skipped, not an error", async () => {
		const summary = await processReportSweep(
			job({ tenantId: "tenant-1" }),
			deps({ refreshTenantReports: async () => ok(null) })
		);
		expect(summary).toEqual({ status: "skipped", reason: "tenants-gone" });
	});

	test("a global sweep with nothing to do is skipped", async () => {
		const summary = await processReportSweep(job({}), deps({ listTenantIds: async () => ok([]) }));
		expect(summary).toEqual({ status: "skipped", reason: "no-tenants" });
	});

	test("a failed tenant listing throws an error that names the step", async () => {
		await expect(
			processReportSweep(job({}), deps({ listTenantIds: async () => err("connection reset") }))
		).rejects.toThrow("list tenants: connection reset");
	});

	test("a failed refresh throws an error that names the step", async () => {
		await expect(
			processReportSweep(
				job({ tenantId: "tenant-1" }),
				deps({ refreshTenantReports: async () => err("deadlock detected") })
			)
		).rejects.toThrow("refresh tenant reports: deadlock detected");
	});
});
