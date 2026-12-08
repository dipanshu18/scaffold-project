import { describe, expect, test } from "bun:test";
import { renderToStaticMarkup } from "react-dom/server";
import { DataTable, type DataTableColumn } from "./data-table";

type Person = { id: string; name: string; score: number };

const columns: DataTableColumn<Person>[] = [
	{ accessorKey: "name", header: "Name" },
	{ accessorKey: "score", header: "Score" },
];

const people: Person[] = [
	{ id: "1", name: "Ada", score: 10 },
	{ id: "2", name: "Bo", score: 20 },
];

describe("DataTable", () => {
	test("renders the headers and one row per record", () => {
		const html = renderToStaticMarkup(<DataTable columns={columns} data={people} getRowId={(row) => row.id} />);

		expect(html).toContain("Name");
		expect(html).toContain("Score");
		expect(html).toContain("Ada");
		expect(html).toContain("Bo");
	});

	test("renders the empty state when there are no rows", () => {
		const html = renderToStaticMarkup(<DataTable columns={columns} data={[]} />);

		expect(html).toContain("No results");
		expect(html).not.toContain("<tbody></tbody>");
	});

	test("paginates and labels the visible slice", () => {
		const many: Person[] = Array.from({ length: 12 }, (_, index) => ({
			id: String(index),
			name: `Person ${index}`,
			score: index,
		}));
		const html = renderToStaticMarkup(<DataTable columns={columns} data={many} pageSize={10} />);

		expect(html).toContain("Showing 1–10 of 12");
		expect(html).toContain("Page 1 of 2");
		expect(html).toContain("Person 9");
		expect(html).not.toContain("Person 10");
	});

	test("uses the caller's empty copy when given one", () => {
		const html = renderToStaticMarkup(
			<DataTable columns={columns} data={[]} empty={<p>Nothing matches that filter.</p>} />
		);

		expect(html).toContain("Nothing matches that filter.");
		expect(html).not.toContain("No results");
	});
});
