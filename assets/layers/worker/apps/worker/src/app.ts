/**
 * The worker has NO public API: a health probe for the platform, and 404 for
 * everything else. A pure function over `(request, status)` so a test drives it with
 * a plain `Request` and no listener.
 */
export type WorkerStatus = {
	/** Whether `REDIS_URL` is configured. */
	redis: boolean;
	/** How many BullMQ workers this process started. */
	workers: number;
};

export function handleRequest(request: Request, status: WorkerStatus): Response {
	const { pathname } = new URL(request.url);
	if (pathname === "/health") {
		return Response.json({ status: "ok", redis: status.redis, workers: status.workers });
	}
	return Response.json({ error: "NOT_FOUND", message: "Not found" }, { status: 404 });
}
