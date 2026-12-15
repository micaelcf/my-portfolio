import { error } from '@sveltejs/kit';
import { and, asc, count, eq, inArray, isNull, or, sql } from 'drizzle-orm';
import * as v from 'valibot';
import { command, getRequestEvent, query } from '$app/server';
import {
	draftSchemas,
	type DocByKind,
	type EntryKind,
	type ExperienceDoc
} from '#lib/content/docs.ts';
import type { ResolvedMedia } from '#lib/content/view-models.ts';
import type { Locale } from '#lib/i18n/locale.ts';
import { auth } from '#lib/server/auth.ts';
import { requireOwner } from '#lib/server/auth/guard.ts';
import { resolverFromIndex, type MediaIndex } from '#lib/server/content/public.ts';
import * as service from '#lib/server/content/service.ts';
import { db } from '#lib/server/db/index.ts';
import { contactMessage, entry, mediaAsset, mediaBlob } from '#lib/server/db/schema.ts';
import { resumeStaleness } from '#lib/server/media/resume.ts';
import { revalidateAll } from '#lib/server/revalidate.ts';

// Backoffice content API over the content service. `requireOwner()` is the first statement of
// every function: remote calls reach `/_app/remote/<id>`, which the hooks' path guard never sees.

/** `draft`: never published · `published`: draft equals the snapshot · `changed`: unpublished changes. */
export type EntryStatus = 'draft' | 'published' | 'changed';
export type EntryRow = {
	id: string;
	kind: EntryKind;
	label: string;
	position: number;
	featured: boolean;
	status: EntryStatus;
};
/** Discriminated by `kind`, so a check on `kind` narrows `draft` and `published`. */
export type EditorEntry<K extends EntryKind = EntryKind> = {
	[P in K]: {
		id: string;
		kind: P;
		draft: DocByKind[P];
		published: DocByKind[P] | null;
		featured: boolean;
	};
}[K];
/** `issues`: dot paths of fields whose shape the draft schema refused. */
export type SaveResult = { ok: true } | { ok: false; issues: string[] };
export type Dashboard = {
	unread: number;
	staleResume: Record<Locale, boolean>;
	changes: EntryRow[];
};

const KINDS = [
	'project',
	'experience',
	'education',
	'certification',
	'skill_group',
	'testimonial',
	'profile'
] as const satisfies readonly EntryKind[];
const kind = v.picklist(KINDS);
const id = v.pipe(v.string(), v.uuid());
const byId = v.object({ id });

const status = sql<EntryStatus>`case when ${entry.published} is null then 'draft' when ${entry.draft} = ${entry.published} then 'published' else 'changed' end`;
const rowColumns = {
	id: entry.id,
	kind: entry.kind,
	position: entry.position,
	featured: entry.featured,
	draft: entry.draft,
	status
};

/** The name the owner knows an entry by (English, the backoffice language). */
function entryLabel(doc: DocByKind[EntryKind]): string {
	if ('slug' in doc) return doc.title.en || doc.slug || 'Untitled project';
	if ('company' in doc)
		return [doc.company, doc.title.en].filter(Boolean).join(' · ') || 'Untitled experience';
	if ('institution' in doc) return doc.institution || 'Untitled education';
	if ('issuer' in doc) return doc.name.en || doc.issuer || 'Untitled certification';
	if ('skills' in doc) return doc.name.en || 'Untitled skill group';
	if ('quote' in doc) return doc.author || 'Untitled testimonial';
	return doc.name || 'Profile';
}

function toRow(r: {
	id: string;
	kind: EntryKind;
	position: number;
	featured: boolean;
	draft: DocByKind[EntryKind];
	status: EntryStatus;
}): EntryRow {
	return {
		id: r.id,
		kind: r.kind,
		label: entryLabel(r.draft),
		position: r.position,
		featured: r.featured,
		status: r.status
	};
}

function isTimeZone(value: string): boolean {
	try {
		return new Intl.DateTimeFormat('en', { timeZone: value }).resolvedOptions().timeZone !== '';
	} catch {
		return false;
	}
}

/** Entries of one kind in list order. */
export const listEntries = query(v.object({ kind }), async ({ kind: k }): Promise<EntryRow[]> => {
	requireOwner();
	const rows = await db
		.select(rowColumns)
		.from(entry)
		.where(eq(entry.kind, k))
		.orderBy(asc(entry.position), asc(entry.createdAt));
	return rows.map(toRow);
});

/** The working copy and the published snapshot of one entry. */
export const getEntry = query(byId, async ({ id: entryId }): Promise<EditorEntry> => {
	requireOwner();
	const [row] = await db
		.select({
			id: entry.id,
			kind: entry.kind,
			draft: entry.draft,
			published: entry.published,
			featured: entry.featured
		})
		.from(entry)
		.where(eq(entry.id, entryId));
	if (!row) error(404, 'Entry not found');
	// jsonb columns are typed per table, not per row: the kind column decides the doc shape.
	return row as EditorEntry;
});

/**
 * Every experience in list order: the project editor's link options, and the published docs the
 * project and profile previews map like the public pages do.
 */
export const experienceOptions = query(
	async (): Promise<{ id: string; label: string; published: ExperienceDoc | null }[]> => {
		requireOwner();
		const rows = await db
			.select({ id: entry.id, draft: entry.draft, published: entry.published })
			.from(entry)
			.where(eq(entry.kind, 'experience'))
			.orderBy(asc(entry.position), asc(entry.createdAt));
		// The kind filter fixes the doc shape the jsonb column types loosely.
		return rows.map((r) => ({
			id: r.id,
			label: entryLabel(r.draft),
			published: r.published as ExperienceDoc | null
		}));
	}
);

/**
 * Preview resolution of picked media, through the same resolver the public pages use. Never
 * selects bytes. Unknown ids resolve to `null`.
 */
export const resolveMedia = query(
	v.object({ ids: v.array(id) }),
	async ({ ids }): Promise<Record<string, ResolvedMedia | null>> => {
		requireOwner();
		const unique = [...new Set(ids)];
		if (unique.length === 0) return {};
		const [assets, blobs] = await Promise.all([
			db
				.select({ id: mediaAsset.id, width: mediaAsset.width, height: mediaAsset.height })
				.from(mediaAsset)
				.where(inArray(mediaAsset.id, unique)),
			db
				.select({
					assetId: mediaBlob.assetId,
					hash: mediaBlob.hash,
					format: mediaBlob.format,
					width: mediaBlob.width
				})
				.from(mediaBlob)
				.where(inArray(mediaBlob.assetId, unique))
				.orderBy(asc(mediaBlob.width))
		]);
		const index: MediaIndex = {};
		for (const a of assets) index[a.id] = { width: a.width, height: a.height, blobs: [] };
		for (const b of blobs) {
			index[b.assetId]?.blobs.push({ hash: b.hash, format: b.format, width: b.width });
		}
		const resolve = resolverFromIndex(index);
		return Object.fromEntries(
			unique.map((assetId) => [assetId, resolve({ assetId, alt: { en: '', 'pt-BR': '' } })])
		);
	}
);

/** Unread inbox count, stale résumé locales and every entry whose draft is not public. */
export const dashboard = query(async (): Promise<Dashboard> => {
	requireOwner();
	const [[{ unread }], staleResume, rows] = await Promise.all([
		db
			.select({ unread: count() })
			.from(contactMessage)
			.where(and(isNull(contactMessage.readAt), isNull(contactMessage.archivedAt))),
		resumeStaleness(),
		db
			.select(rowColumns)
			.from(entry)
			.where(or(isNull(entry.published), sql`${entry.draft} <> ${entry.published}`))
			.orderBy(asc(entry.kind), asc(entry.position), asc(entry.createdAt))
	]);
	return { unread, staleResume, changes: rows.map(toRow) };
});

/** A blank entry at the end of its list. The profile is a singleton. */
export const createEntry = command(
	v.object({ kind }),
	async ({ kind: k }): Promise<{ id: string }> => {
		requireOwner();
		if (k === 'profile') {
			const [existing] = await db
				.select({ id: entry.id })
				.from(entry)
				.where(eq(entry.kind, 'profile'));
			if (existing) error(409, 'The profile already exists');
		}
		return { id: await service.createEntry(k) };
	}
);

/** Stores the working copy. Shape only: completeness is the publish gate's concern. */
export const saveEntry = command(
	v.object({ id, kind, doc: v.unknown() }),
	async ({ id: entryId, kind: k, doc }): Promise<SaveResult> => {
		requireOwner();
		const parsed = v.safeParse(draftSchemas[k], doc);
		if (!parsed.success) {
			return {
				ok: false,
				issues: [...new Set(parsed.issues.map((issue) => v.getDotPath(issue) ?? '(root)'))]
			};
		}
		if ('timezone' in parsed.output) {
			const tz = parsed.output.timezone;
			if (tz !== '' && !isTimeZone(tz)) return { ok: false, issues: ['timezone'] };
		}
		await service.saveDraft(entryId, k, parsed.output);
		return { ok: true };
	}
);

export const publishEntry = command(byId, ({ id: entryId }): Promise<service.PublishResult> => {
	requireOwner();
	return service.publish(entryId);
});

/** Refused with `linked_projects` for an experience that published projects still link. */
export const unpublishEntry = command(byId, ({ id: entryId }): Promise<service.UnpublishResult> => {
	requireOwner();
	return service.unpublish(entryId);
});

/** Working copy := published snapshot. */
export const discardEntry = command(byId, async ({ id: entryId }): Promise<{ ok: true }> => {
	requireOwner();
	await service.discardDraft(entryId);
	return { ok: true };
});

/** Unpublished entries only; refused with `linked_projects` like `unpublishEntry`. */
export const deleteEntry = command(byId, ({ id: entryId }): Promise<service.DeleteResult> => {
	requireOwner();
	return service.deleteEntry(entryId);
});

export const reorderEntries = command(
	v.object({ kind, ids: v.array(id) }),
	({ kind: k, ids }): Promise<service.Revalidation> => {
		requireOwner();
		return service.reorder(k, ids);
	}
);

export const setFeatured = command(
	v.object({ id, featured: v.boolean() }),
	({ id: entryId, featured }): Promise<service.Revalidation> => {
		requireOwner();
		return service.setFeatured(entryId, featured);
	}
);

/** Manual recovery after a failed revalidation: every public path. */
export const revalidateEverything = command((): Promise<{ failed: string[] }> => {
	requireOwner();
	return revalidateAll();
});

/** Ends the owner session; the client then navigates to `/admin/login`. */
export const logout = command(async (): Promise<{ ok: true }> => {
	requireOwner();
	await auth.api.signOut({ headers: getRequestEvent().request.headers });
	return { ok: true };
});
