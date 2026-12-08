import { ArrowDownIcon, ArrowUpIcon, CaretUpDownIcon } from "@phosphor-icons/react";
import {
	type ColumnDef,
	createPaginatedRowModel,
	createSortedRowModel,
	flexRender,
	type Row,
	type RowData,
	rowPaginationFeature,
	rowSortingFeature,
	tableFeatures,
	useTable,
} from "@tanstack/react-table";
import type React from "react";
import { useMemo } from "react";
import { pageCount, paginationSummary } from "../../lib/data-table.pure";
import { cn } from "../../lib/utils";
import { Button } from "./button";
import { Empty, EmptyDescription, EmptyHeader, EmptyTitle } from "./empty";
import { Table, TableBody, TableCaption, TableCell, TableHead, TableHeader, TableRow } from "./table";

/**
 * The feature set is module scope on purpose: TanStack Table treats a new `features`
 * object as a new table and reprocesses every row model. Only sorting and pagination are
 * registered, so a column def cannot depend on a feature the table does not have.
 */
const dataTableFeatures = tableFeatures({
	paginatedRowModel: createPaginatedRowModel(),
	rowPaginationFeature,
	rowSortingFeature,
	sortedRowModel: createSortedRowModel(),
});

export type DataTableColumn<TData extends RowData> = ColumnDef<typeof dataTableFeatures, TData>;

export type DataTableProps<TData extends RowData> = {
	columns: ReadonlyArray<DataTableColumn<TData>>;
	data: ReadonlyArray<TData>;
	/** Rows per page. Values that are not a positive finite number fall back to 10. */
	pageSize?: number;
	/** Copy for the no-rows state. Defaults to a neutral "No results" block. */
	empty?: React.ReactNode;
	caption?: React.ReactNode;
	getRowId?: (originalRow: TData, index: number, parent?: Row<typeof dataTableFeatures, TData>) => string;
	className?: string;
};

/**
 * A small, typed table over `@tanstack/react-table`.
 *
 * It deliberately knows nothing about routing, querying or a data shape: the caller
 * passes `columns` and `data`, and a cell that needs a link renders one from the app.
 * Sorting is per-column (a `sortFn` or the built-in alphanumeric default) and pagination
 * is client-side; for server pagination, pass one page of `data` and set `pageSize` to
 * its length.
 *
 * The empty state reuses `Empty` because "nothing here yet" and "nothing matches" are
 * different situations and the caller usually wants the second one's remedies.
 */
export function DataTable<TData extends RowData>({
	caption,
	className,
	columns,
	data,
	empty,
	getRowId,
	pageSize = 10,
}: DataTableProps<TData>): React.ReactElement {
	const safePageSize = Number.isFinite(pageSize) && pageSize > 0 ? Math.trunc(pageSize) : 10;
	const initialState = useMemo(() => ({ pagination: { pageIndex: 0, pageSize: safePageSize } }), [safePageSize]);

	const table = useTable({
		columns,
		data,
		features: dataTableFeatures,
		getRowId,
		initialState,
	});

	const rows = table.getRowModel().rows;
	const columnCount = table.getAllLeafColumns().length;
	const pageIndex = table.state.pagination.pageIndex;
	const totalPages = pageCount(data.length, safePageSize);

	return (
		<div className={cn("grid gap-4", className)} data-slot="data-table">
			<Table>
				{caption ? <TableCaption>{caption}</TableCaption> : null}
				<TableHeader>
					{table.getHeaderGroups().map((headerGroup) => (
						<TableRow key={headerGroup.id}>
							{headerGroup.headers.map((header) => {
								if (header.isPlaceholder) {
									return <TableHead key={header.id} />;
								}
								const sorted = header.column.getIsSorted();
								const canSort = header.column.getCanSort();
								return (
									<TableHead
										aria-sort={
											sorted === "asc" ? "ascending" : sorted === "desc" ? "descending" : canSort ? "none" : undefined
										}
										key={header.id}
									>
										{canSort ? (
											<button
												className="-mx-1 inline-flex items-center gap-1 rounded-sm px-1 py-0.5 hover:text-foreground focus-visible:outline-none focus-visible:ring-[3px] focus-visible:ring-ring/50"
												onClick={header.column.getToggleSortingHandler()}
												type="button"
											>
												{flexRender(header.column.columnDef.header, header.getContext())}
												{sorted === "asc" ? (
													<ArrowUpIcon aria-hidden="true" className="size-3.5" />
												) : sorted === "desc" ? (
													<ArrowDownIcon aria-hidden="true" className="size-3.5" />
												) : (
													<CaretUpDownIcon aria-hidden="true" className="size-3.5 opacity-50" />
												)}
											</button>
										) : (
											flexRender(header.column.columnDef.header, header.getContext())
										)}
									</TableHead>
								);
							})}
						</TableRow>
					))}
				</TableHeader>
				<TableBody>
					{rows.length > 0 ? (
						rows.map((row) => (
							<TableRow key={row.id}>
								{row.getAllCells().map((cell) => (
									<TableCell key={cell.id}>{flexRender(cell.column.columnDef.cell, cell.getContext())}</TableCell>
								))}
							</TableRow>
						))
					) : (
						<TableRow>
							<TableCell className="p-0" colSpan={Math.max(columnCount, 1)}>
								{empty ?? (
									<Empty className="border-0">
										<EmptyHeader>
											<EmptyTitle>No results</EmptyTitle>
											<EmptyDescription>There is nothing to show yet.</EmptyDescription>
										</EmptyHeader>
									</Empty>
								)}
							</TableCell>
						</TableRow>
					)}
				</TableBody>
			</Table>
			{totalPages > 1 ? (
				<div className="flex flex-wrap items-center justify-between gap-3" data-slot="data-table-pagination">
					<p className="text-muted-foreground text-sm">{paginationSummary(pageIndex, safePageSize, data.length)}</p>
					<div className="flex items-center gap-2">
						<Button
							disabled={!table.getCanPreviousPage()}
							onClick={() => table.previousPage()}
							size="sm"
							type="button"
							variant="outline"
						>
							Previous
						</Button>
						<span className="text-muted-foreground text-sm">
							Page {pageIndex + 1} of {totalPages}
						</span>
						<Button
							disabled={!table.getCanNextPage()}
							onClick={() => table.nextPage()}
							size="sm"
							type="button"
							variant="outline"
						>
							Next
						</Button>
					</div>
				</div>
			) : null}
		</div>
	);
}
