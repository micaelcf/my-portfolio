import { and, eq, inArray, isNotNull, ne, sql } from 'drizzle-orm';
import * as v from 'valibot';
import { completeness, type MissingField } from '#lib/content/completeness.ts';
import {
	draftSchemas,
	emptyDoc,
	type DocByKind,
	type EntryKind,
	type ExperienceDoc,
	type MediaRef,
	type ProfileDoc,
	type ProjectDoc,
	type TestimonialDoc
} from '#lib/content/docs.ts';
import { publishedProjectSlugs } from '#lib/server/content/public.ts';
import { db } from '#lib/server/db/index.ts';
import { entry, mediaAsset } from '#lib/server/db/schema.ts';
import { discardOg, discardUnrecordedOg, generateOg } from '#lib/server/og/generate.ts';
import {
	gonePathsFor,
	localizedPages,
	pathsFor,
	projectOrderPaths,
	revalidate,
	revalidateAll,
	type Change
} from '#lib/server/revalidate.ts';

// Draft → published → unpublished under the completeness gate (contract/boundaries.md "Publish").
// DB work happens in one transaction; OG and revalidation run after commit and never roll back.

type Tx = Parameters<Parameters<typeof db.transaction>[0]>[0];

/** Paths whose revalidation failed, for the admin toast. */
export type Revalidation = { failed: string[] };

export type PublishResult =
	| ({ ok: true } & Revalidation)
	| { ok: false; reason: 'incomplete'; missing: MissingField[] }
	| { ok: false; reason: 'slug_taken' | 'experience_unpublished' };

/** An experience that published projects still link to cannot be unpublished or deleted. */
export type LinkedProjects = { ok: false; reason: 'linked_projects'; slugs: string[] };
export type UnpublishResult = ({ ok: true } & Revalidation) | LinkedProjects;
export type DeleteResult = { ok: true } | LinkedProjects;

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const PROJECT_LIST_PATHS = localizedPages(['/', '/projects']);
const SLUG_INDEX = 'entry_project_slug_uq';

export async function createEntry<K extends EntryKind>(kind: K): Promise<string> {
	const [row] = await db
		.insert(entry)
		.values({
			kind,
			draft: emptyDoc(kind),
			// New entries go to the end of their list.
			position: sql`(select coalesce(max(${entry.position}) + 1, 0) from ${entry} where ${entry.kind} = ${kind})`
		})
		.returning({ id: entry.id });
	return row.id;
}

/** Validates the draft shape and stores it. Never touches the published snapshot. */
export async function saveDraft<K extends EntryKind>(
	id: string,
	kind: K,
	doc: DocByKind[K]
): Promise<void> {
	const draft = v.parse(draftSchemas[kind], doc);
	const rows = await db
		.update(entry)
		.set({ draft, draftUpdatedAt: new Date() })
		.where(and(eq(entry.id, id), eq(entry.kind, kind)))
		.returning({ id: entry.id });
	if (rows.length === 0) throw new Error(`No ${kind} entry ${id}`);
}

async function lockEntry(tx: Tx, id: string) {
	const [row] = await tx
		.select({
			kind: entry.kind,
			draft: entry.draft,
			published: entry.published,
			slug: entry.slug,
			ogAssets: entry.ogAssets
		})
		.from(entry)
		.where(eq(entry.id, id))
		.for('update');
	if (!row) throw new Error(`No entry ${id}`);
	return row;
}

/**
 * Published project pages that also render the change: those linked to an experience; all of
 * them for the profile, and for a project, whose "Related case studies" pick by experience and
 * display order.
 */
async function affectedProjectSlugs(tx: Tx, kind: EntryKind, id: string) {
	if (kind === 'experience') return publishedProjectSlugs(id, tx);
	if (kind === 'profile' || kind === 'project') return publishedProjectSlugs(undefined, tx);
	return [];
}

/** Published projects linking this experience; unpublish/delete must leave none dangling. */
async function linkedProjects(tx: Tx, kind: EntryKind, id: string): Promise<LinkedProjects | null> {
	if (kind !== 'experience') return null;
	const slugs = await publishedProjectSlugs(id, tx);
	return slugs.length > 0 ? { ok: false, reason: 'linked_projects', slugs } : null;
}

async function isPublishedExperience(tx: Tx, id: string): Promise<boolean> {
	if (!UUID.test(id)) return false;
	// FOR SHARE: a concurrent unpublish of the experience (FOR UPDATE) cannot interleave.
	const [row] = await tx
		.select({ id: entry.id })
		.from(entry)
		.where(and(eq(entry.id, id), eq(entry.kind, 'experience'), isNotNull(entry.published)))
		.for('share');
	return row !== undefined;
}

function mediaRefs(kind: EntryKind, doc: DocByKind[EntryKind]): [string, MediaRef | null][] {
	if (kind === 'project') {
		const project = doc as ProjectDoc;
		return [
			['cover', project.cover],
			...project.gallery.map((ref, i): [string, MediaRef] => [`gallery.${i}`, ref])
		];
	}
	if (kind === 'experience') return [['companyLogo', (doc as ExperienceDoc).companyLogo]];
	if (kind === 'profile') return [['avatar', (doc as ProfileDoc).avatar]];
	if (kind === 'testimonial') return [['avatar', (doc as TestimonialDoc).avatar]];
	return [];
}

/** `<path>.assetId` for every MediaRef whose asset does not exist (e.g. deleted in another tab). */
async function missingMedia(
	tx: Tx,
	kind: EntryKind,
	doc: DocByKind[EntryKind]
): Promise<MissingField[]> {
	const refs = mediaRefs(kind, doc).flatMap(([path, ref]) => (ref ? [{ path, ref }] : []));
	const ids = [...new Set(refs.map(({ ref }) => ref.assetId).filter((id) => UUID.test(id)))];
	// FOR SHARE: the media delete guard (FOR UPDATE) waits for this publish, then sees the reference.
	const found =
		ids.length === 0
			? []
			: await tx
					.select({ id: mediaAsset.id })
					.from(mediaAsset)
					.where(inArray(mediaAsset.id, ids))
					.for('share');
	const present = new Set(found.map((row) => row.id));
	return refs
		.filter(({ ref }) => !present.has(ref.assetId))
		.map(({ path }) => ({ path: `${path}.assetId`, locale: null }));
}

/** A concurrent publish took the slug between our check and our commit. */
function isSlugConflict(error: unknown): boolean {
	const cause = error instanceof Error ? error.cause : undefined; // drizzle wraps the driver error
	return (
		typeof cause === 'object' &&
		cause !== null &&
		'code' in cause &&
		cause.code === '23505' &&
		'constraint_name' in cause &&
		cause.constraint_name === SLUG_INDEX
	);
}

async function revalidateSafely(paths: string[], gone: string[] = []): Promise<string[]> {
	try {
		return (await revalidate(paths, { gone })).failed;
	} catch (error) {
		console.error(`Revalidation failed for: ${paths.join(', ')}`, error);
		return paths;
	}
}

export async function publish(id: string): Promise<PublishResult> {
	let change: Change;
	let previousOg: string[];
	try {
		const gated = await db.transaction(async (tx) => {
			const row = await lockEntry(tx, id);
			const gate = completeness(row.kind, row.draft);
			if (!gate.ok) return { ok: false, reason: 'incomplete', missing: gate.missing } as const;
			const missing = await missingMedia(tx, row.kind, row.draft);
			if (missing.length > 0) return { ok: false, reason: 'incomplete', missing } as const;

			let slug: string | null = null;
			if (row.kind === 'project') {
				const doc = row.draft as ProjectDoc;
				const [taken] = await tx
					.select({ id: entry.id })
					.from(entry)
					.where(and(eq(entry.kind, 'project'), eq(entry.slug, doc.slug), ne(entry.id, id)));
				if (taken) return { ok: false, reason: 'slug_taken' } as const;
				if (doc.experienceId !== null && !(await isPublishedExperience(tx, doc.experienceId)))
					return { ok: false, reason: 'experience_unpublished' } as const;
				slug = doc.slug;
			}

			await tx
				.update(entry)
				.set({ published: row.draft, publishedAt: new Date(), slug })
				.where(eq(entry.id, id));
			return {
				ok: true,
				change: {
					kind: row.kind,
					slug,
					previousSlug: row.slug,
					projectSlugs: await affectedProjectSlugs(tx, row.kind, id)
				},
				previousOg: row.ogAssets ? Object.values(row.ogAssets) : []
			} as const;
		});
		if (!gated.ok) return gated;
		({ change, previousOg } = gated);
	} catch (error) {
		if (isSlugConflict(error)) return { ok: false, reason: 'slug_taken' };
		throw error;
	}

	// After commit: failures are reported, never rolled back.
	let og: string[] = [];
	try {
		const generated = await generateOg(id);
		if (generated) og = Object.values(generated);
	} catch (error) {
		console.error(`OG generation failed for entry ${id}`, error);
	}
	const failed = await revalidateSafely(pathsFor(change), gonePathsFor(change));
	// The superseded OG images go once every page that linked them is fresh; after a failed
	// revalidation they stay until `revalidateEverything` sweeps them.
	const superseded = previousOg.filter((assetId) => !og.includes(assetId));
	if (failed.length === 0 && superseded.length > 0) {
		try {
			await discardOg(superseded);
		} catch (error) {
			console.error(`Discarding the previous OG images of entry ${id} failed`, error);
		}
	}
	return { ok: true, failed };
}

/**
 * Manual recovery: `revalidateAll`, then, only when every path refreshed (no cached page links
 * them any more), the OG images no entry records: superseded by a publish whose revalidation
 * failed, or left by a deleted entry.
 */
export async function revalidateEverything(): Promise<Revalidation> {
	const result = await revalidateAll();
	if (result.failed.length === 0) await discardUnrecordedOg();
	return result;
}

/**
 * Removes the public snapshot (and the project slug), then revalidates the old paths. Refused for
 * an experience that published projects still link to.
 */
export async function unpublish(id: string): Promise<UnpublishResult> {
	const outcome = await db.transaction(async (tx) => {
		const row = await lockEntry(tx, id);
		const linked = await linkedProjects(tx, row.kind, id);
		if (linked) return linked;
		await tx
			.update(entry)
			.set({ published: null, publishedAt: null, slug: null })
			.where(eq(entry.id, id));
		const change: Change = {
			kind: row.kind,
			slug: row.slug,
			unpublished: true,
			projectSlugs: await affectedProjectSlugs(tx, row.kind, id)
		};
		return { ok: true, change } as const;
	});
	if (!outcome.ok) return outcome;
	const { change } = outcome;
	return { ok: true, failed: await revalidateSafely(pathsFor(change), gonePathsFor(change)) };
}

/** Resets the working copy to the published snapshot. */
export async function discardDraft(id: string): Promise<void> {
	const rows = await db
		.update(entry)
		.set({ draft: sql`${entry.published}`, draftUpdatedAt: new Date() })
		.where(and(eq(entry.id, id), isNotNull(entry.published)))
		.returning({ id: entry.id });
	if (rows.length === 0) throw new Error(`Entry ${id} has no published version to restore`);
}

/** Sets `position` 0..n-1 in the given order. List metadata: public immediately. */
export async function reorder(kind: EntryKind, orderedIds: string[]): Promise<Revalidation> {
	await db.transaction(async (tx) => {
		for (const [position, id] of orderedIds.entries()) {
			const rows = await tx
				.update(entry)
				.set({ position })
				.where(and(eq(entry.id, id), eq(entry.kind, kind)))
				.returning({ id: entry.id });
			if (rows.length === 0) throw new Error(`No ${kind} entry ${id}`);
		}
	});
	return {
		failed: await revalidateSafely(
			kind === 'project' ? projectOrderPaths(await publishedProjectSlugs()) : pathsFor({ kind })
		)
	};
}

/** Flags a project for the home page. List metadata: public immediately. */
export async function setFeatured(id: string, featured: boolean): Promise<Revalidation> {
	const rows = await db
		.update(entry)
		.set({ featured })
		.where(and(eq(entry.id, id), eq(entry.kind, 'project')))
		.returning({ id: entry.id });
	if (rows.length === 0) throw new Error(`No project entry ${id}`);
	return { failed: await revalidateSafely(PROJECT_LIST_PATHS) };
}

/**
 * Deletes an entry that has no published snapshot; published entries must be unpublished first.
 * Refused for an experience that published projects still link to.
 */
export async function deleteEntry(id: string): Promise<DeleteResult> {
	return db.transaction(async (tx) => {
		const row = await lockEntry(tx, id);
		if (row.published !== null) throw new Error(`Entry ${id} is published; unpublish it first`);
		const linked = await linkedProjects(tx, row.kind, id);
		if (linked) return linked;
		await tx.delete(entry).where(eq(entry.id, id));
		return { ok: true } as const;
	});
}
