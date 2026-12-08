/**
 * The user-file bucket: one scope per (tenant, record), with every key derived here so a
 * caller never invents one.
 *
 * The scope is both a convention and the AUTHORIZATION check. An API that accepts a key
 * back from a browser ("attach the file I just uploaded") re-derives the prefix the
 * caller may touch and refuses anything outside it — a sticky key from another tenant is
 * the classic object-storage bug, and it is a string comparison, not a query.
 */
import { type AsyncResult, err, ok, type Result } from "@__SCOPE__/types/result";
import type { Bucket, ObjectData } from "./bucket";
import { extensionFor, INVALID_KEY_SEGMENT, isKeyUnder, objectKey } from "./keys.pure";

/** Every user file lives under this prefix, so one lifecycle rule and one deletion sweep see them all. */
export const FILES_PREFIX = "files";

export const FILE_OUT_OF_SCOPE = "Object does not belong to this record";

export type FilesScope = { readonly tenantId: string; readonly recordId: string };
export type FilesTarget = FilesScope & { readonly contentType: string; readonly id?: string };
export type FilesUpload = FilesTarget & { readonly data: ObjectData };

export type FilesBucket = {
	/** The `files/{tenant}/{record}/` prefix a caller may read. */
	scopePrefix(scope: FilesScope): Result<string>;
	upload(input: FilesUpload): AsyncResult<{ key: string; bytes: number }>;
	download(key: string, scope: FilesScope): AsyncResult<Blob>;
	remove(key: string, scope: FilesScope): AsyncResult<void>;
	downloadUrl(key: string, scope: FilesScope, requestedSeconds?: number): Result<string>;
	uploadUrl(target: FilesTarget, requestedSeconds?: number): Result<{ key: string; url: string }>;
};

export type FilesBucketOptions = {
	bucket: Bucket;
	/** The object id. Injected so a test gets a stable key. */
	newId?: () => string;
};

export function createFilesBucket({ bucket, newId = () => crypto.randomUUID() }: FilesBucketOptions): FilesBucket {
	const scopePrefix = (scope: FilesScope): Result<string> => {
		const key = objectKey(FILES_PREFIX, scope.tenantId, scope.recordId);
		return key.success ? ok(`${key.data}/`) : key;
	};

	const fileKey = (target: FilesTarget): Result<string> => {
		const extension = extensionFor(target.contentType);
		return objectKey(FILES_PREFIX, target.tenantId, target.recordId, `${target.id ?? newId()}.${extension}`);
	};

	const inScope = (key: string, scope: FilesScope): Result<string> => {
		const prefix = scopePrefix(scope);
		if (!prefix.success) return prefix;
		return isKeyUnder(key, prefix.data) ? ok(key) : err(FILE_OUT_OF_SCOPE);
	};

	return {
		scopePrefix,

		async upload(input) {
			const key = fileKey(input);
			if (!key.success) return err(key.error);
			return bucket.put(key.data, input.data, input.contentType);
		},

		async download(key, scope) {
			const checked = inScope(key, scope);
			if (!checked.success) return err(checked.error);
			return bucket.get(checked.data);
		},

		async remove(key, scope) {
			const checked = inScope(key, scope);
			if (!checked.success) return err(checked.error);
			return bucket.remove(checked.data);
		},

		downloadUrl(key, scope, requestedSeconds) {
			const checked = inScope(key, scope);
			if (!checked.success) return checked;
			return bucket.downloadUrl(checked.data, requestedSeconds);
		},

		uploadUrl(target, requestedSeconds) {
			const key = fileKey(target);
			if (!key.success) return key;
			const url = bucket.uploadUrl(key.data, target.contentType, requestedSeconds);
			return url.success ? ok({ key: key.data, url: url.data }) : url;
		},
	};
}

export { INVALID_KEY_SEGMENT };
