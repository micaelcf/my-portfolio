import { createHash } from 'node:crypto';
import { eq } from 'drizzle-orm';
import { afterAll, beforeEach, describe, expect, it, vi } from 'vite-plus/test';
import type { DocByKind, EntryKind, MediaRef } from '#lib/content/docs.ts';
import { fixtureDoc } from '#lib/content/__fixtures__/docs.ts';
import { db } from '#lib/server/db/index.ts';
import { entry, mediaAsset, mediaBlob, mediaBytes, resumeFile } from '#lib/server/db/schema.ts';
import type { TestDb } from '#lib/server/db/test-db.ts';
import {
	getHomeData,
	getProjectBySlug,
	getResumeData,
	listProjects,
	ogImages,
	resolverFromIndex
} from './public.ts';
import { createEntry, publish, saveDraft, unpublish } from './service.ts';

// `db` is the module client swapped for a throwaway database whose logger records every query.
const h = vi.hoisted(() => ({ t: undefined as TestDb | undefined, queries: [] as string[] }));
// vi.mock factories are hoisted above the static imports, so they load modules dynamically.
vi.mock('#lib/server/db/index.ts', async () => {
	const { createTestDb } = await import('#lib/server/db/test-db.ts');
	const { drizzle } = await import('drizzle-orm/postgres-js');
	const schema = await import('#lib/server/db/schema.ts');
	h.t = await createTestDb();
	const logger = { logQuery: (query: string) => void h.queries.push(query) };
	return { db: drizzle(h.t.db.$client, { schema, logger }) };
});
vi.mock('$app/env/private', () => ({
	ORIGIN: 'https://example.test',
	BYPASS_TOKEN: 'bypass-token-'.padEnd(40, 'x')
}));
vi.mock('#lib/server/og/generate.ts', () => ({ generateOg: vi.fn(() => Promise.resolve(null)) }));
vi.mock('#lib/server/revalidate.ts', async (importOriginal) => ({
	...(await importOriginal<object>()),
	revalidate: vi.fn(() => Promise.resolve({ failed: [] as string[] }))
}));

afterAll(async () => {
	await h.t?.close();
});

beforeEach(async () => {
	await db.delete(entry);
	await db.delete(resumeFile);
	await db.delete(mediaAsset);
});

async function entryOf<K extends EntryKind>(kind: K, doc: DocByKind[K], publishIt = true) {
	const id = await createEntry(kind);
	await saveDraft(id, kind, doc);
	if (publishIt) expect(await publish(id)).toMatchObject({ ok: true });
	return id;
}

/** An image asset with AVIF/WebP blobs at 640 and 1280 px. */
async function imageAsset(name: string) {
	const [asset] = await db
		.insert(mediaAsset)
		.values({ kind: 'image', originalName: name, width: 1600, height: 900 })
		.returning({ id: mediaAsset.id });
	const blobs = (['avif', 'webp'] as const).flatMap((format) =>
		[640, 1280].map((width) => {
			const bytes = Buffer.from(`${name}-${format}-${width}`);
			const hash = createHash('sha256').update(bytes).digest('hex');
			return { hash, assetId: asset.id, format, width, size: bytes.length, bytes };
		})
	);
	await db.insert(mediaBytes).values(blobs.map(({ hash, bytes }) => ({ hash, bytes })));
	await db.insert(mediaBlob).values(blobs);
	return { id: asset.id, hashes: blobs.map((b) => b.hash) };
}

const ref = (assetId: string): MediaRef => ({ assetId, alt: { en: 'Alt', 'pt-BR': 'Alt' } });

function project(slug: string, over: Partial<DocByKind['project']> = {}) {
	return { ...fixtureDoc('project'), slug, cover: null, gallery: [], ...over };
}

function experience(company: string, start: string) {
	const doc = fixtureDoc('experience');
	return { ...doc, company, companyLogo: null, period: { start, end: null } };
}

describe('public reads', () => {
	it('published only: reads the snapshot, never the draft, and never selects bytes', async () => {
		const cover = await imageAsset('cover');
		const body = await imageAsset('body');
		await entryOf('profile', { ...fixtureDoc('profile'), avatar: null });

		const v1 = project('console', {
			cover: ref(cover.id),
			body: { en: `![shot](/media/${body.hashes[3]}.webp)`, 'pt-BR': 'Corpo' }
		});
		const id = await entryOf('project', v1);
		const v2 = { ...v1, slug: 'console-v2', title: { en: 'Draft title', 'pt-BR': 'Rascunho' } };
		await saveDraft(id, 'project', v2);

		const goneId = await entryOf('project', project('gone'));
		await unpublish(goneId);
		await entryOf('project', project('never-published'), false);

		h.queries.length = 0;
		const found = await getProjectBySlug('console');
		expect(found?.doc).toEqual(v1);
		expect(Object.keys(found?.mediaIndex ?? {}).sort()).toEqual([cover.id, body.id].sort());
		expect(await getProjectBySlug('console-v2')).toBeNull();
		expect(await getProjectBySlug('gone')).toBeNull();
		expect(await getProjectBySlug('never-published')).toBeNull();

		const list = await listProjects();
		expect(list.docs).toEqual([v1]);
		expect(list.mediaIndex[cover.id].blobs).toHaveLength(4);
		await getHomeData();
		await getResumeData();

		expect(h.queries.some((q) => q.includes('"media_blob"'))).toBe(true);
		expect(h.queries.filter((q) => q.includes('"bytes"'))).toEqual([]);
		for (const asset of Object.values(list.mediaIndex)) {
			for (const blob of asset.blobs)
				expect(Object.keys(blob).sort()).toEqual(['format', 'hash', 'width']);
		}
	});

	it('home data: profile, ordered experiences, featured projects, skills, resume locales and media', async () => {
		const avatar = await imageAsset('avatar');
		const logo = await imageAsset('logo');
		const coverA = await imageAsset('cover-a');
		const coverB = await imageAsset('cover-b');
		const unrelated = await imageAsset('unrelated');

		const profile = { ...fixtureDoc('profile'), avatar: ref(avatar.id) };
		await entryOf('profile', profile);

		// position asc, then start desc
		const late = experience('Late', '2020-01');
		const older = experience('Older', '2018-01');
		const newer = { ...experience('Newer', '2021-05'), companyLogo: ref(logo.id) };
		const lateId = await entryOf('experience', late);
		await entryOf('experience', older);
		await entryOf('experience', newer);
		await entryOf('experience', experience('Unpublished', '2022-01'), false);
		await db.update(entry).set({ position: 0 }).where(eq(entry.kind, 'experience'));
		await db.update(entry).set({ position: 1 }).where(eq(entry.id, lateId));

		const second = project('second', { cover: ref(coverA.id) });
		const first = project('first', { cover: ref(coverB.id) });
		const secondId = await entryOf('project', second);
		const firstId = await entryOf('project', first);
		const plainId = await entryOf('project', project('not-featured', { cover: ref(unrelated.id) }));
		const draftId = await entryOf('project', project('draft-featured'), false);
		await db.update(entry).set({ featured: true, position: 1 }).where(eq(entry.id, secondId));
		await db.update(entry).set({ featured: true, position: 0 }).where(eq(entry.id, firstId));
		await db.update(entry).set({ featured: false }).where(eq(entry.id, plainId));
		await db.update(entry).set({ featured: true }).where(eq(entry.id, draftId));

		const skills = fixtureDoc('skill_group');
		await entryOf('skill_group', skills);
		await db.insert(resumeFile).values({ locale: 'pt-BR', assetId: unrelated.id });

		const home = await getHomeData();

		expect(home.profile).toEqual(profile);
		expect(home.experiences.map((e) => e.company)).toEqual(['Newer', 'Older', 'Late']);
		expect(home.featured).toEqual([first, second]);
		expect(home.skills).toEqual([skills]);
		expect(home.resumeLocales).toEqual(['pt-BR']);
		expect((await getResumeData()).resumeLocales).toEqual(['pt-BR']);
		await db.delete(resumeFile);
		expect((await getResumeData()).resumeLocales).toEqual([]);
		for (const asset of [avatar, logo, coverA, coverB]) {
			expect(home.mediaIndex[asset.id]?.blobs.map((b) => b.hash).sort()).toEqual(
				[...asset.hashes].sort()
			);
		}
		const portrait = resolverFromIndex(home.mediaIndex)(profile.avatar);
		expect(portrait).toMatchObject({ width: 1600, height: 900 });
		expect(portrait?.srcset.avif).toMatch(
			/^\/media\/[0-9a-f]{64}\.avif 640w, \/media\/[0-9a-f]{64}\.avif 1280w$/
		);
		expect(portrait?.fallback).toBe(`/media/${avatar.hashes[3]}.webp`);
	});

	it('home data: published testimonials in position order, with their avatars; none when unpublished', async () => {
		const avatar = await imageAsset('testimonial-avatar');
		await entryOf('profile', { ...fixtureDoc('profile'), avatar: null });

		const withAvatar = { ...fixtureDoc('testimonial'), author: 'Ana', avatar: ref(avatar.id) };
		const plain = { ...fixtureDoc('testimonial'), author: 'Bruno', avatar: null };
		const anaId = await entryOf('testimonial', withAvatar);
		const brunoId = await entryOf('testimonial', plain);
		await entryOf('testimonial', { ...plain, author: 'Draft only' }, false);
		await db.update(entry).set({ position: 1 }).where(eq(entry.id, anaId));
		await db.update(entry).set({ position: 0 }).where(eq(entry.id, brunoId));

		const home = await getHomeData();
		expect(home.testimonials).toEqual([plain, withAvatar]);
		expect(home.mediaIndex[avatar.id]?.blobs.map((b) => b.hash).sort()).toEqual(
			[...avatar.hashes].sort()
		);

		await unpublish(anaId);
		await unpublish(brunoId);
		expect((await getHomeData()).testimonials).toEqual([]);
	});

	it('og images: per-locale PNG paths of the published entry, null when unset or unpublished', async () => {
		async function ogAsset(name: string) {
			const [asset] = await db
				.insert(mediaAsset)
				.values({ kind: 'og', originalName: name, width: 1200, height: 630 })
				.returning({ id: mediaAsset.id });
			const bytes = Buffer.from(`og-${name}`);
			const hash = createHash('sha256').update(bytes).digest('hex');
			await db.insert(mediaBytes).values({ hash, bytes });
			await db
				.insert(mediaBlob)
				.values({ hash, assetId: asset.id, format: 'png', width: 1200, size: bytes.length });
			return { id: asset.id, path: `/media/${hash}.png` };
		}
		const [en, pt, profileEn, profilePt] = await Promise.all(
			['en', 'pt', 'profile-en', 'profile-pt'].map(ogAsset)
		);
		const profileId = await entryOf('profile', { ...fixtureDoc('profile'), avatar: null });
		const withOg = await entryOf('project', project('with-og'));
		await entryOf('project', project('without-og'));
		const draftOnly = await entryOf('project', project('draft-only'), false);
		await db
			.update(entry)
			.set({ ogAssets: { en: en.id, 'pt-BR': pt.id } })
			.where(eq(entry.id, withOg));
		await db
			.update(entry)
			.set({ ogAssets: { en: profileEn.id, 'pt-BR': profilePt.id } })
			.where(eq(entry.id, profileId));
		await db
			.update(entry)
			.set({ ogAssets: { en: en.id, 'pt-BR': pt.id } })
			.where(eq(entry.id, draftOnly));

		h.queries.length = 0;
		expect(await ogImages({ kind: 'project', slug: 'with-og' })).toEqual({
			en: en.path,
			'pt-BR': pt.path
		});
		expect(await ogImages({ kind: 'profile' })).toEqual({
			en: profileEn.path,
			'pt-BR': profilePt.path
		});
		expect(await ogImages({ kind: 'project', slug: 'without-og' })).toBeNull();
		expect(await ogImages({ kind: 'project', slug: 'draft-only' })).toBeNull();
		expect(await ogImages({ kind: 'project', slug: 'nope' })).toBeNull();
		expect(h.queries.filter((q) => q.includes('"bytes"'))).toEqual([]);
	});
});
