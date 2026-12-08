/**
 * Object-key conventions. Pure: no I/O, no env, safe to import anywhere (a browser
 * bundle included) — a client can derive the key it is about to upload to.
 *
 * A key is a `/`-joined path of SEGMENTS, ordered from the widest scope to the narrowest:
 *
 *     {domain}/{tenantId}/{recordId}/{file}
 *     attachments/ws_123/file_456.png
 *
 * - The tenant comes first, so "everything this tenant owns" is one prefix — a listing,
 *   a lifecycle rule, an export or a deletion request is one call.
 * - Segments are ids the server minted, never user-typed text: a file's display name
 *   belongs in the database (and in `Content-Disposition` at download time), not in the
 *   key, where it would be a path-traversal and an encoding problem.
 * - The extension comes from a CLOSED content-type table, never from the client's
 *   filename, so a caller-supplied string never becomes part of a key.
 */
import { err, ok, type Result } from "@__SCOPE__/types/result";

/** Segments are short, URL-safe ids. Anything else is refused rather than escaped. */
const SEGMENT = /^[A-Za-z0-9][A-Za-z0-9._-]*$/;
const MAX_SEGMENT_LENGTH = 128;
/** S3's own limit is 1024 bytes; staying well under leaves room for a prefix added later. */
const MAX_KEY_LENGTH = 512;

export const INVALID_KEY_SEGMENT = "Invalid object key segment";

/** Joins validated segments into a key. Refuses empty, `.`/`..`, slashes and anything not URL-safe. */
export function objectKey(...segments: string[]): Result<string> {
	if (segments.length === 0) return err(INVALID_KEY_SEGMENT);
	for (const segment of segments) {
		if (segment.length > MAX_SEGMENT_LENGTH || !SEGMENT.test(segment) || segment.includes("..")) {
			return err(INVALID_KEY_SEGMENT);
		}
	}
	const key = segments.join("/");
	return key.length > MAX_KEY_LENGTH ? err(INVALID_KEY_SEGMENT) : ok(key);
}

/**
 * True when `key` sits strictly inside `prefix` (a directory ending in `/`). This is the
 * check an endpoint runs before acting on a key a CLIENT sent back ("attach the file I
 * just uploaded"): re-derive the prefix the caller is allowed to touch, then require it.
 */
export function isKeyUnder(key: string, prefix: string): boolean {
	if (!prefix.endsWith("/") || !key.startsWith(prefix)) return false;
	const rest = key.slice(prefix.length);
	return rest !== "" && rest.split("/").every((segment) => SEGMENT.test(segment) && !segment.includes(".."));
}

/** Content type → extension. Closed on purpose: an unknown type stores as `.bin`. */
const EXTENSIONS: Record<string, string> = {
	"image/jpeg": "jpg",
	"image/png": "png",
	"image/gif": "gif",
	"image/webp": "webp",
	"application/pdf": "pdf",
	"text/plain": "txt",
	"text/csv": "csv",
	"application/json": "json",
};

export const FALLBACK_EXTENSION = "bin";

/** Normalises first: browsers and webhooks send `IMAGE/JPEG; charset=utf-8`. */
export function extensionFor(contentType: string): string {
	const normalized = contentType.split(";")[0]?.trim().toLowerCase() ?? "";
	return EXTENSIONS[normalized] ?? FALLBACK_EXTENSION;
}

/** Presigned URLs are bearer credentials: keep them short-lived. 15 minutes covers a slow mobile upload. */
export const DEFAULT_PRESIGN_SECONDS = 15 * 60;
/** S3 SigV4 refuses anything longer than 7 days. */
export const MAX_PRESIGN_SECONDS = 7 * 24 * 60 * 60;

/** Clamps a requested lifetime into (0, 7 days]. */
export function presignSeconds(requested: number | undefined): number {
	if (requested === undefined || !Number.isFinite(requested) || requested <= 0) return DEFAULT_PRESIGN_SECONDS;
	return Math.min(Math.floor(requested), MAX_PRESIGN_SECONDS);
}
