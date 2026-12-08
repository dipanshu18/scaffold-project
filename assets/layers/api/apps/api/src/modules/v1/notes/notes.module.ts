import { Elysia, t } from "elysia";
import { formatZodError, jsonBody } from "@/lib/request-schemas";
import {
	createNoteBodySchema,
	createNoteResponse,
	getNoteResponse,
	listNotesQuery,
	listNotesResponse,
} from "@/modules/v1/notes/notes.schema";
import { notesService } from "@/modules/v1/notes/services/notes.service";

/**
 * EXAMPLE feature module — rename it to the first real domain, or delete it once one
 * exists. It shows the whole slice: route → schema → service → pure, with tests at
 * each layer.
 *
 * A route file only translates HTTP: parse the input, call ONE service method,
 * return its DTO. Every route declares `response:` (typed client + runtime
 * validation) and `detail:` (OpenAPI) — route-contract.contract.test.ts enforces it.
 * Guards are added with `.use(requireRole(...))` at the top of the chain.
 */
export const notesModule = new Elysia({ name: "notes", prefix: "/notes", tags: ["Notes"] })
	.get("", ({ query }) => notesService.list(query), {
		query: listNotesQuery,
		response: listNotesResponse,
		detail: { summary: "List notes", description: "Newest first, paginated." },
	})
	.get("/:id", ({ params }) => notesService.get(params.id), {
		params: t.Object({ id: t.String() }),
		response: getNoteResponse,
		detail: { summary: "Get a note" },
	})
	.post(
		"",
		async ({ body, set }) => {
			const parsed = createNoteBodySchema.safeParse(body);
			if (!parsed.success) {
				set.status = 400;
				return { errors: formatZodError(parsed.error) };
			}
			set.status = 201;
			return notesService.create(parsed.data);
		},
		{
			response: createNoteResponse,
			detail: {
				summary: "Create a note",
				description: "Titles are unique ignoring case; a duplicate is a 409.",
				requestBody: jsonBody(createNoteBodySchema),
			},
		}
	);
