import { type TSchema, t } from "elysia";

/**
 * Shared response schemas. A route returns the raw DTO on success (no
 * `{ data }` envelope) and failures are thrown `ApiError`s rendered by `onError`.
 * Declaring `response:` on every route does two things:
 *
 * 1. The OpenAPI plugin emits it into the spec, so the generated client carries
 *    real response types.
 * 2. Elysia validates the response at runtime and — with `normalize`, the default —
 *    STRIPS undeclared fields. A schema must therefore list every field a consumer
 *    reads; a field missing here silently disappears from the wire.
 */

/**
 * The unified error DTO: a machine-readable `error` code plus a human `message`.
 * `additionalProperties` keeps an ApiError's optional `details` from being stripped.
 */
export const errorResponse = t.Object({ error: t.String(), message: t.String() }, { additionalProperties: true });

/** A request body that failed its zod schema (see `formatZodError`). */
export const validationErrorResponse = t.Object({
	errors: t.Array(t.Object({ path: t.String(), message: t.String() })),
});

/** 1-indexed pagination query. `t.Numeric` coerces the on-the-wire strings. */
export const paginationQuery = t.Object({
	page: t.Optional(t.Numeric({ minimum: 1 })),
	pageSize: t.Optional(t.Numeric({ minimum: 1, maximum: 100 })),
});

/**
 * The one paginated envelope: `{ data, page, pageSize, total, hasMore }`, built at
 * runtime by `buildPage` (lib/pagination.ts).
 *
 * Counters are `t.Number({ multipleOf: 1 })`, not `t.Integer()`: Elysia's coercible
 * Integer makes the generated client type them `string | number`.
 */
export function paginatedResponse<T extends TSchema>(item: T) {
	return t.Object({
		data: t.Array(item),
		page: t.Number({ multipleOf: 1 }),
		pageSize: t.Number({ multipleOf: 1 }),
		total: t.Number({ multipleOf: 1 }),
		hasMore: t.Boolean(),
	});
}
