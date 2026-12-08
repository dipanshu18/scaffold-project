/**
 * Pagination arithmetic for `DataTable`, kept out of the component so it can be tested
 * without React. All page indexes are zero-based; all row numbers are one-based and
 * inclusive, which is what the footer copy shows a person.
 */

export type PageRange = { start: number; end: number };

function normalizeSize(pageSize: number): number {
	return Number.isFinite(pageSize) && pageSize > 0 ? Math.trunc(pageSize) : 0;
}

/** The number of pages needed for the rows, or 0 when there are none. */
export function pageCount(totalRows: number, pageSize: number): number {
	const size = normalizeSize(pageSize);
	if (totalRows <= 0 || size === 0) {
		return 0;
	}
	return Math.ceil(totalRows / size);
}

/** Clamps a page index into the pages that actually exist. */
export function clampPageIndex(pageIndex: number, totalRows: number, pageSize: number): number {
	const lastPage = Math.max(pageCount(totalRows, pageSize) - 1, 0);
	return Math.min(Math.max(0, Math.trunc(pageIndex)), lastPage);
}

/**
 * The one-based, inclusive row numbers visible on the page.
 *
 * A page past the end (which a data change can produce) reports `{ start: 0, end: 0 }`
 * rather than inventing a range, so the footer never claims rows that are not there.
 */
export function pageRange(pageIndex: number, pageSize: number, totalRows: number): PageRange {
	const size = normalizeSize(pageSize);
	if (totalRows <= 0 || size === 0) {
		return { start: 0, end: 0 };
	}
	const firstIndex = Math.max(0, Math.trunc(pageIndex)) * size;
	if (firstIndex >= totalRows) {
		return { start: 0, end: 0 };
	}
	return { start: firstIndex + 1, end: Math.min(firstIndex + size, totalRows) };
}

/** The footer sentence: "Showing 1–10 of 42", or "No rows". */
export function paginationSummary(pageIndex: number, pageSize: number, totalRows: number): string {
	const range = pageRange(pageIndex, pageSize, totalRows);
	if (range.start === 0) {
		return "No rows";
	}
	return `Showing ${range.start}–${range.end} of ${totalRows}`;
}
