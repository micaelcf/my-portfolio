import { and, eq, isNotNull, ne, sql } from 'drizzle-orm';
import * as v from 'valibot';
import { completeness, type MissingField } from '#lib/content/completeness.ts';
import {
	draftSchemas,
	emptyDoc,
	type DocByKind,
	type EntryKind,
	type ProjectDoc
} from '#lib/content/docs.ts';
import { publishedProjectSlugs } from '#lib/server/content/public.ts';
import { db } from '#lib/server/db/index.ts';
import { entry } from '#lib/server/db/schema.ts';
import { generateOg } from '#lib/server/og/generate.ts';
import { pathsFor, revalidate, type Change } from '#lib/server/revalidate.ts';

// Draft → published → unpublished under the completeness gate (contract/boundaries.md "Publish").
// DB work happens in one transaction; OG and revalidation run after commit and never roll back.

type Tx = Parameters<Parameters<typeof db.transaction>[0]>[0];

/** Paths whose revalidation failed, for the admin toast. */
export type Revalidation = { failed: string[] };

export type PublishResult =
	| ({ ok: true } & Revalidation)
	| { ok: false; reason: 'incomplete'; missing: MissingField[] }
	| { ok: false; reason: 'slug_taken' | 'experience_unpublished' };

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const PROJECT_LIST_PATHS = ['/', '/pt', '/projects', '/pt/projects'];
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
		.select({ kind: entry.kind, draft: entry.draft, published: entry.published, slug: entry.slug })
		.from(entry)
		.where(eq(entry.id, id))
		.for('update');
	if (!row) throw new Error(`No entry ${id}`);
	return row;
}

/** Published project pages that render this entry too (linked projects, or all for the profile). */
async function affectedProjectSlugs(tx: Tx, kind: EntryKind, id: string) {
	if (kind === 'experience') return publishedProjectSlugs(id, tx);
	if (kind === 'profile') return publishedProjectSlugs(undefined, tx);
	return [];
}

async function isPublishedExperience(tx: Tx, id: string): Promise<boolean> {
	if (!UUID.test(id)) return false;
	const [row] = await tx
		.select({ id: entry.id })
		.from(entry)
		.where(and(eq(entry.id, id), eq(entry.kind, 'experience'), isNotNull(entry.published)));
	return row !== undefined;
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

async function revalidateSafely(paths: string[]): Promise<string[]> {
	try {
		return (await revalidate(paths)).failed;
	} catch (error) {
		console.error('Revalidation failed', error);
		return paths;
	}
}

export async function publish(id: string): Promise<PublishResult> {
	let change: Change;
	try {
		const gated = await db.transaction(async (tx) => {
			const row = await lockEntry(tx, id);
			const gate = completeness(row.kind, row.draft);
			if (!gate.ok) return { ok: false, reason: 'incomplete', missing: gate.missing } as const;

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
				}
			} as const;
		});
		if (!gated.ok) return gated;
		change = gated.change;
	} catch (error) {
		if (isSlugConflict(error)) return { ok: false, reason: 'slug_taken' };
		throw error;
	}

	// After commit: failures are reported, never rolled back.
	try {
		await generateOg(id);
	} catch (error) {
		console.error(`OG generation failed for entry ${id}`, error);
	}
	return { ok: true, failed: await revalidateSafely(pathsFor(change)) };
}

/** Removes the public snapshot (and the project slug), then revalidates the old paths. */
export async function unpublish(id: string): Promise<Revalidation> {
	const change = await db.transaction(async (tx) => {
		const row = await lockEntry(tx, id);
		await tx
			.update(entry)
			.set({ published: null, publishedAt: null, slug: null })
			.where(eq(entry.id, id));
		return {
			kind: row.kind,
			slug: row.slug,
			projectSlugs: await affectedProjectSlugs(tx, row.kind, id)
		};
	});
	return { failed: await revalidateSafely(pathsFor(change)) };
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
		failed: await revalidateSafely(kind === 'project' ? PROJECT_LIST_PATHS : pathsFor({ kind }))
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

/** Deletes an entry that has no published snapshot; published entries must be unpublished first. */
export async function deleteEntry(id: string): Promise<void> {
	await db.transaction(async (tx) => {
		const row = await lockEntry(tx, id);
		if (row.published !== null) throw new Error(`Entry ${id} is published; unpublish it first`);
		await tx.delete(entry).where(eq(entry.id, id));
	});
}
