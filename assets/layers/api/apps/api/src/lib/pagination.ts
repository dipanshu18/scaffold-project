/**
 * Framework-free pagination math shared by every paginated endpoint. The matching
 * schemas are `paginationQuery` / `paginatedResponse` in lib/response-schemas.ts.
 */

/** Hard upper bound on rows per page (matches the `pageSize` maximum in `paginationQuery`). */
export const MAX_PAGE_SIZE = 100;
export const DEFAULT_PAGE_SIZE = 25;

export interface PageInput {
	page: number;
	pageSize: number;
	offset: number;
}

export interface Page<T> {
	data: T[];
	page: number;
	pageSize: number;
	total: number;
	hasMore: boolean;
}

/** Clamp raw (already coerced) query params into safe bounds and derive the offset. */
export function clampPage(page?: number, pageSize?: number, defaultPageSize: number = DEFAULT_PAGE_SIZE): PageInput {
	const safePage = Math.max(1, Math.floor(page ?? 1));
	const safeSize = Math.min(MAX_PAGE_SIZE, Math.max(1, Math.floor(pageSize ?? defaultPageSize)));
	return { page: safePage, pageSize: safeSize, offset: (safePage - 1) * safeSize };
}

/** `hasMore` is true while the rows seen up to and including this page fall short of `total`. */
export function buildPage<T>(data: T[], meta: { page: number; pageSize: number; total: number }): Page<T> {
	const { page, pageSize, total } = meta;
	return { data, page, pageSize, total, hasMore: (page - 1) * pageSize + data.length < total };
}
