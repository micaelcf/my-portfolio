import { count, eq } from 'drizzle-orm';
import { afterAll, beforeEach, describe, expect, it, vi } from 'vite-plus/test';
import { completeness } from '#lib/content/completeness.ts';
import { emptyDoc, type DocByKind, type EntryKind } from '#lib/content/docs.ts';
import { FIXTURE_ASSET_IDS, fixtureDoc } from '#lib/content/__fixtures__/docs.ts';
import { db } from '#lib/server/db/index.ts';
import { entry, mediaAsset } from '#lib/server/db/schema.ts';
import type { TestDb } from '#lib/server/db/test-db.ts';
import { generateOg } from '#lib/server/og/generate.ts';
import { pathsFor, projectOrderPaths, revalidate, revalidateAll } from '#lib/server/revalidate.ts';
import {
	createEntry,
	deleteEntry,
	discardDraft,
	publish,
	reorder,
	revalidateEverything,
	saveDraft,
	setFeatured,
	unpublish
} from './service.ts';

// `db` is the module client swapped for a throwaway database (see createTestDb).
const h = vi.hoisted(() => ({ t: undefined as TestDb | undefined }));
// vi.mock factories are hoisted above the static imports, so they load modules dynamically.
vi.mock('#lib/server/db/index.ts', async () => {
	const { createTestDb } = await import('#lib/server/db/test-db.ts');
	h.t = await createTestDb();
	return { db: h.t.db };
});
vi.mock('$app/env/private', () => ({
	ORIGIN: 'https://example.test',
	BYPASS_TOKEN: 'bypass-token-'.padEnd(40, 'x')
}));
vi.mock('#lib/server/og/generate.ts', async (importOriginal) => ({
	...(await importOriginal<object>()),
	generateOg: vi.fn(() => Promise.resolve(null))
}));
vi.mock('#lib/server/revalidate.ts', async (importOriginal) => ({
	...(await importOriginal<object>()),
	revalidate: vi.fn(() => Promise.resolve({ failed: [] as string[] })),
	revalidateAll: vi.fn(() => Promise.resolve({ failed: [] as string[] }))
}));

afterAll(async () => {
	await h.t?.close();
});

beforeEach(async () => {
	vi.clearAllMocks();
	await db.delete(entry);
	await db.delete(mediaAsset);
	// The fixture docs reference these assets; publish checks that they exist.
	await db.insert(mediaAsset).values(
		Object.values(FIXTURE_ASSET_IDS).map((id) => ({
			id,
			kind: 'image' as const,
			originalName: id
		}))
	);
});

/** A page in both locales with its `__data.json` twins (written from the check, not the code). */
function page(en: string): string[] {
	if (en === '/') return ['/', '/__data.json', '/pt', '/pt/__data.json'];
	return [en, `${en}/__data.json`, `/pt${en}`, `/pt${en}/__data.json`];
}

async function draftEntry<K extends EntryKind>(kind: K, doc: DocByKind[K] = fixtureDoc(kind)) {
	const id = await createEntry(kind);
	await saveDraft(id, kind, doc);
	return id;
}

async function row(id: string) {
	const [r] = await db.select().from(entry).where(eq(entry.id, id));
	return r;
}

async function publishedEntry<K extends EntryKind>(kind: K, doc: DocByKind[K] = fixtureDoc(kind)) {
	const id = await draftEntry(kind, doc);
	expect(await publish(id)).toMatchObject({ ok: true });
	return id;
}

describe('content service', () => {
	it('save draft updates only draft and draftUpdatedAt', async () => {
		const v1 = fixtureDoc('project');
		const id = await publishedEntry('project', v1);
		const before = await row(id);

		const v2 = fixtureDoc('project');
		v2.slug = 'renamed-console';
		v2.title.en = 'Renamed console';
		await saveDraft(id, 'project', v2);
		const after = await row(id);

		expect(after.draft).toEqual(v2);
		expect(after.draftUpdatedAt.getTime()).toBeGreaterThan(before.draftUpdatedAt.getTime());
		expect(after.published).toEqual(v1);
		expect(after.publishedAt).toEqual(before.publishedAt);
		expect(after.slug).toBe('edge-dns-console');
		const { draft: _d1, draftUpdatedAt: _u1, ...restBefore } = before;
		const { draft: _d2, draftUpdatedAt: _u2, ...restAfter } = after;
		expect(restAfter).toEqual(restBefore);
	});

	it('save draft rejects a doc that is not shape-valid', async () => {
		const id = await createEntry('project');
		const bad = { ...fixtureDoc('project'), slug: 'Not A Slug' };
		await expect(saveDraft(id, 'project', bad)).rejects.toThrow();
		expect((await row(id)).draft).toEqual(emptyDoc('project'));
	});

	it('publish gate refuses an incomplete draft with the completeness missing fields', async () => {
		const doc = fixtureDoc('project');
		doc.title['pt-BR'] = '';
		doc.body.en = '  ';
		const id = await draftEntry('project', doc);

		const result = await publish(id);

		const expected = completeness('project', doc).missing;
		expect(expected.length).toBeGreaterThan(0);
		expect(result).toEqual({ ok: false, reason: 'incomplete', missing: expected });
		const after = await row(id);
		expect(after.published).toBeNull();
		expect(after.publishedAt).toBeNull();
		expect(after.slug).toBeNull();
		expect(revalidate).not.toHaveBeenCalled();
		expect(generateOg).not.toHaveBeenCalled();
	});

	it('publish gate refuses media references whose asset no longer exists', async () => {
		await db.delete(mediaAsset);
		await db
			.insert(mediaAsset)
			.values({ id: FIXTURE_ASSET_IDS.gallery, kind: 'image', originalName: 'kept' });
		const doc = fixtureDoc('project');
		doc.gallery.push({
			assetId: '00000000-0000-4000-8000-00000000dead',
			alt: { en: 'Gone', 'pt-BR': 'Removida' }
		});
		const id = await draftEntry('project', doc);

		expect(await publish(id)).toEqual({
			ok: false,
			reason: 'incomplete',
			missing: [
				{ path: 'cover.assetId', locale: null },
				{ path: 'gallery.1.assetId', locale: null }
			]
		});
		expect((await row(id)).published).toBeNull();
		expect(revalidate).not.toHaveBeenCalled();

		const profile = await draftEntry('profile');
		expect(await publish(profile)).toEqual({
			ok: false,
			reason: 'incomplete',
			missing: [{ path: 'avatar.assetId', locale: null }]
		});
		const experience = await draftEntry('experience');
		expect(await publish(experience)).toEqual({
			ok: false,
			reason: 'incomplete',
			missing: [{ path: 'companyLogo.assetId', locale: null }]
		});
		const testimonial = await draftEntry('testimonial');
		expect(await publish(testimonial)).toEqual({
			ok: false,
			reason: 'incomplete',
			missing: [{ path: 'avatar.assetId', locale: null }]
		});
	});

	it('publish copies a complete draft into published, with publishedAt and slug', async () => {
		const doc = fixtureDoc('project');
		const id = await draftEntry('project', doc);

		expect(await publish(id)).toEqual({ ok: true, failed: [] });

		const after = await row(id);
		expect(after.published).toEqual(doc);
		expect(after.published).toEqual(after.draft);
		expect(after.publishedAt).not.toBeNull();
		expect(after.slug).toBe(doc.slug);

		const expId = await draftEntry('experience');
		expect(await publish(expId)).toEqual({ ok: true, failed: [] });
		const exp = await row(expId);
		expect(exp.published).toEqual(fixtureDoc('experience'));
		expect(exp.publishedAt).not.toBeNull();
		expect(exp.slug).toBeNull();
	});

	describe('project rules', () => {
		it('refuses a slug another published project holds, without writing', async () => {
			await publishedEntry('project');
			const id = await draftEntry('project'); // same fixture slug
			const before = await row(id);
			vi.clearAllMocks();

			expect(await publish(id)).toEqual({ ok: false, reason: 'slug_taken' });
			expect(await row(id)).toEqual(before);
			expect(revalidate).not.toHaveBeenCalled();
		});

		it('allows republishing a project under its own slug', async () => {
			const id = await publishedEntry('project');
			expect(await publish(id)).toMatchObject({ ok: true });
		});

		it('refuses linking an unpublished experience, without writing', async () => {
			const experienceId = await draftEntry('experience');
			const doc = fixtureDoc('project');
			doc.experienceId = experienceId;
			const id = await draftEntry('project', doc);
			const before = await row(id);

			expect(await publish(id)).toEqual({ ok: false, reason: 'experience_unpublished' });
			expect(await row(id)).toEqual(before);

			const notAnEntry = fixtureDoc('project');
			notAnEntry.slug = 'dangling-link';
			notAnEntry.experienceId = '00000000-0000-4000-8000-000000000999';
			const danglingId = await draftEntry('project', notAnEntry);
			expect(await publish(danglingId)).toEqual({ ok: false, reason: 'experience_unpublished' });
			expect((await row(danglingId)).published).toBeNull();

			expect(await publish(experienceId)).toMatchObject({ ok: true });
			expect(await publish(id)).toMatchObject({ ok: true });
		});
	});

	describe('transitions', () => {
		it('unpublish nulls published, publishedAt and slug', async () => {
			const id = await publishedEntry('project');
			expect(await unpublish(id)).toEqual({ ok: true, failed: [] });
			const after = await row(id);
			expect(after.published).toBeNull();
			expect(after.publishedAt).toBeNull();
			expect(after.slug).toBeNull();
			expect(after.draft).toEqual(fixtureDoc('project'));
		});

		it('discardDraft restores the published snapshot', async () => {
			const v1 = fixtureDoc('skill_group');
			const id = await publishedEntry('skill_group', v1);
			const v2 = fixtureDoc('skill_group');
			v2.skills = ['Changed'];
			await saveDraft(id, 'skill_group', v2);

			await discardDraft(id);
			const after = await row(id);
			expect(after.draft).toEqual(after.published);
			expect(after.draft).toEqual(v1);
		});

		it('deleteEntry refuses a published entry and deletes nothing', async () => {
			const id = await publishedEntry('education');
			const [{ n: before }] = await db.select({ n: count() }).from(entry);

			await expect(deleteEntry(id)).rejects.toThrow();
			const [{ n: after }] = await db.select({ n: count() }).from(entry);
			expect(after).toBe(before);
			expect(await row(id)).toBeDefined();

			await unpublish(id);
			expect(await deleteEntry(id)).toEqual({ ok: true });
			expect(await row(id)).toBeUndefined();
		});

		it('refuses to unpublish or delete an experience that published projects link to', async () => {
			const experienceId = await publishedEntry('experience');
			const linked = fixtureDoc('project');
			linked.experienceId = experienceId;
			const projectId = await publishedEntry('project', linked);
			vi.clearAllMocks();

			const refused = { ok: false, reason: 'linked_projects', slugs: ['edge-dns-console'] };
			expect(await unpublish(experienceId)).toEqual(refused);
			expect((await row(experienceId)).published).toEqual(fixtureDoc('experience'));
			expect(revalidate).not.toHaveBeenCalled();

			// A pre-fix state: the experience is unpublished while a published project still links it.
			await db
				.update(entry)
				.set({ published: null, publishedAt: null })
				.where(eq(entry.id, experienceId));
			expect(await deleteEntry(experienceId)).toEqual(refused);
			expect(await row(experienceId)).toBeDefined();

			await unpublish(projectId);
			expect(await deleteEntry(experienceId)).toEqual({ ok: true });
			expect(await row(experienceId)).toBeUndefined();
		});

		it('unpublishes an experience once no published project links it', async () => {
			const experienceId = await publishedEntry('experience');
			const linked = fixtureDoc('project');
			linked.experienceId = experienceId;
			await draftEntry('project', linked); // draft link only
			expect(await unpublish(experienceId)).toEqual({ ok: true, failed: [] });
			expect((await row(experienceId)).published).toBeNull();
		});
	});

	describe('revalidate after commit', () => {
		it('revalidates pathsFor(change) once after a successful publish, every case study included', async () => {
			await publishedEntry('project', { ...fixtureDoc('project'), slug: 'other-case' });
			const id = await draftEntry('project');
			vi.clearAllMocks();
			await publish(id);
			expect(revalidate).toHaveBeenCalledTimes(1);
			const [paths, options] = vi.mocked(revalidate).mock.calls[0];
			const expected = pathsFor({
				kind: 'project',
				slug: 'edge-dns-console',
				previousSlug: null,
				projectSlugs: ['edge-dns-console', 'other-case']
			});
			expect([...paths].sort()).toEqual([...expected].sort());
			expect(paths).toContain('/pt/projects/other-case');
			expect(options).toEqual({ gone: [] });
			expect(generateOg).toHaveBeenCalledWith(id);
		});

		it('reorder of projects revalidates every published case study and the sitemap', async () => {
			const a = await publishedEntry('project');
			const b = await publishedEntry('project', { ...fixtureDoc('project'), slug: 'other-case' });
			vi.clearAllMocks();
			await reorder('project', [b, a]);
			expect(revalidate).toHaveBeenCalledWith(
				projectOrderPaths(['other-case', 'edge-dns-console']),
				{ gone: [] }
			);
		});

		it('unpublish revalidates the old paths and expects the project page to be gone', async () => {
			const id = await publishedEntry('project');
			vi.clearAllMocks();

			await unpublish(id);
			expect(revalidate).toHaveBeenCalledTimes(1);
			const [paths, options] = vi.mocked(revalidate).mock.calls[0];
			expect(paths).toEqual(
				pathsFor({ kind: 'project', slug: 'edge-dns-console', unpublished: true, projectSlugs: [] })
			);
			expect([...(options?.gone ?? [])].sort()).toEqual(
				[
					...page('/projects/edge-dns-console'),
					'/projects/edge-dns-console.md',
					'/pt/projects/edge-dns-console.md'
				].sort()
			);
		});

		it('includes the previous slug when a published project changes slug', async () => {
			const id = await publishedEntry('project');
			vi.clearAllMocks();
			const doc = fixtureDoc('project');
			doc.slug = 'dns-console';
			await saveDraft(id, 'project', doc);

			await publish(id);
			const expected = pathsFor({
				kind: 'project',
				slug: 'dns-console',
				previousSlug: 'edge-dns-console',
				projectSlugs: ['dns-console']
			});
			expect(expected).toContain('/pt/projects/edge-dns-console');
			expect(revalidate).toHaveBeenCalledTimes(1);
			const [paths, options] = vi.mocked(revalidate).mock.calls[0];
			expect(paths).toEqual(expected);
			expect([...(options?.gone ?? [])].sort()).toEqual(
				[
					...page('/projects/edge-dns-console'),
					'/projects/edge-dns-console.md',
					'/pt/projects/edge-dns-console.md'
				].sort()
			);
		});

		it('includes the pages of published projects linked to an experience', async () => {
			const experienceId = await publishedEntry('experience');
			const linked = fixtureDoc('project');
			linked.experienceId = experienceId;
			await publishedEntry('project', linked);
			vi.clearAllMocks();

			await publish(experienceId);
			expect(revalidate).toHaveBeenCalledTimes(1);
			expect(revalidate).toHaveBeenCalledWith(
				pathsFor({ kind: 'experience', projectSlugs: ['edge-dns-console'] }),
				{ gone: [] }
			);
		});

		it('keeps the publish when revalidate rejects and returns the failed paths', async () => {
			vi.mocked(revalidate).mockRejectedValueOnce(new Error('network down'));
			const id = await draftEntry('project');

			const result = await publish(id);

			const paths = pathsFor({
				kind: 'project',
				slug: 'edge-dns-console',
				previousSlug: null,
				projectSlugs: ['edge-dns-console']
			});
			expect(result).toEqual({ ok: true, failed: paths });
			expect((await row(id)).published).toEqual(fixtureDoc('project'));
		});

		it('returns the paths revalidate reports as failed', async () => {
			vi.mocked(revalidate).mockResolvedValueOnce({ failed: ['/pt/projects'] });
			const id = await draftEntry('project');
			expect(await publish(id)).toEqual({ ok: true, failed: ['/pt/projects'] });
		});

		describe('superseded OG images', () => {
			async function ogAsset() {
				const [{ id }] = await db
					.insert(mediaAsset)
					.values({ kind: 'og', originalName: 'og.png' })
					.returning({ id: mediaAsset.id });
				return id;
			}

			/** The next `generateOg` stores two new images and records them, as the real one does. */
			function regenerates() {
				vi.mocked(generateOg).mockImplementationOnce(async (entryId) => {
					const ogAssets = { en: await ogAsset(), 'pt-BR': await ogAsset() };
					await db.update(entry).set({ ogAssets }).where(eq(entry.id, entryId));
					return ogAssets;
				});
			}

			async function ogIds() {
				const rows = await db
					.select({ id: mediaAsset.id })
					.from(mediaAsset)
					.where(eq(mediaAsset.kind, 'og'));
				return rows.map(({ id }) => id).sort();
			}

			async function recordedOg(id: string) {
				return Object.values((await row(id)).ogAssets ?? {});
			}

			it('a republish deletes the previous images once its revalidation succeeded', async () => {
				regenerates();
				const id = await publishedEntry('profile');
				regenerates();

				expect(await publish(id)).toEqual({ ok: true, failed: [] });

				expect(await ogIds()).toEqual((await recordedOg(id)).sort());
			});

			it('keeps them after a failed revalidation, until revalidateEverything fully succeeds', async () => {
				regenerates();
				const id = await publishedEntry('profile');
				const first = await recordedOg(id);
				regenerates();
				vi.mocked(revalidate).mockResolvedValueOnce({ failed: ['/'] });

				await publish(id);
				const second = await recordedOg(id);
				expect(await ogIds()).toEqual([...first, ...second].sort());

				// Past the sweep's grace window, as they would be by the time the owner recovers.
				await db
					.update(mediaAsset)
					.set({ createdAt: new Date(Date.now() - 60 * 60 * 1000) })
					.where(eq(mediaAsset.kind, 'og'));
				vi.mocked(revalidateAll).mockResolvedValueOnce({ failed: ['/pt'] });
				expect(await revalidateEverything()).toEqual({ failed: ['/pt'] });
				expect(await ogIds()).toEqual([...first, ...second].sort());

				expect(await revalidateEverything()).toEqual({ failed: [] });
				expect(await ogIds()).toEqual([...second].sort());
			});

			it('keeps the recorded images when OG generation fails on republish', async () => {
				regenerates();
				const id = await publishedEntry('profile');
				const recorded = await recordedOg(id);
				vi.mocked(generateOg).mockRejectedValueOnce(new Error('satori failed'));

				expect(await publish(id)).toEqual({ ok: true, failed: [] });

				expect(await recordedOg(id)).toEqual(recorded);
				expect(await ogIds()).toEqual([...recorded].sort());
			});
		});

		it('keeps the publish and still revalidates when OG generation fails', async () => {
			vi.mocked(generateOg).mockRejectedValueOnce(new Error('satori failed'));
			const id = await draftEntry('profile');

			expect(await publish(id)).toEqual({ ok: true, failed: [] });
			expect((await row(id)).published).toEqual(fixtureDoc('profile'));
			expect(revalidate).toHaveBeenCalledTimes(1);
		});
	});

	describe('list metadata', () => {
		it('reorder sets position 0..n-1 in the given order', async () => {
			const a = await draftEntry('skill_group');
			const b = await draftEntry('skill_group');
			const c = await draftEntry('skill_group');

			await reorder('skill_group', [c, a, b]);
			expect((await row(c)).position).toBe(0);
			expect((await row(a)).position).toBe(1);
			expect((await row(b)).position).toBe(2);

			await reorder('skill_group', [b, c, a]);
			expect((await row(b)).position).toBe(0);
			expect((await row(c)).position).toBe(1);
			expect((await row(a)).position).toBe(2);
		});

		it('reorder rejects an id of another kind and changes nothing', async () => {
			const a = await draftEntry('skill_group');
			const b = await draftEntry('skill_group');
			const other = await draftEntry('education');
			await reorder('skill_group', [a, b]);

			await expect(reorder('skill_group', [b, other, a])).rejects.toThrow();
			expect((await row(a)).position).toBe(0);
			expect((await row(b)).position).toBe(1);
		});

		it('setFeatured flips the flag and revalidates the home and project lists', async () => {
			const id = await draftEntry('project');
			expect((await row(id)).featured).toBe(false);

			await setFeatured(id, true);
			expect((await row(id)).featured).toBe(true);
			expect(revalidate).toHaveBeenCalledTimes(1);
			expect([...vi.mocked(revalidate).mock.calls[0][0]].sort()).toEqual(
				[...page('/'), ...page('/projects')].sort()
			);

			await setFeatured(id, false);
			expect((await row(id)).featured).toBe(false);
			expect(revalidate).toHaveBeenCalledTimes(2);
		});
	});
});
