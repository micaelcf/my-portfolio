import { eq } from 'drizzle-orm';
import { afterAll, beforeEach, describe, expect, it, vi } from 'vite-plus/test';
import { fixtureDoc } from '#lib/content/__fixtures__/docs.ts';
import { db } from '#lib/server/db/index.ts';
import { entry, resumeFile } from '#lib/server/db/schema.ts';
import type { TestDb } from '#lib/server/db/test-db.ts';
import { discoveryProjects, sitemapContent } from './discovery.ts';

const h = vi.hoisted(() => ({ t: undefined as TestDb | undefined }));
// vi.mock factories are hoisted above the static imports, so they load modules dynamically.
vi.mock('#lib/server/db/index.ts', async () => {
	const { createTestDb } = await import('#lib/server/db/test-db.ts');
	h.t = await createTestDb();
	return { db: h.t.db };
});

afterAll(async () => {
	await h.t?.close();
});

beforeEach(async () => {
	await db.delete(resumeFile);
	await db.delete(entry);
});

const at = (iso: string) => new Date(iso);

async function seed() {
	const experience = fixtureDoc('experience');
	const [{ id: experienceId }] = await db
		.insert(entry)
		.values({
			kind: 'experience',
			draft: experience,
			published: experience,
			publishedAt: at('2026-03-01T00:00:00Z')
		})
		.returning({ id: entry.id });
	const project = (slug: string, position: number, publishedAt: Date | null, live = true) => {
		const doc = { ...fixtureDoc('project'), slug, experienceId };
		return {
			kind: 'project' as const,
			slug: live ? slug : null,
			position,
			draft: doc,
			published: live ? doc : null,
			publishedAt
		};
	};
	await db.insert(entry).values([
		project('second', 1, at('2026-05-01T00:00:00Z')),
		project('first', 0, at('2026-04-01T00:00:00Z')),
		// Unpublished after a later publish: its date must not count.
		project('gone', 2, at('2026-12-01T00:00:00Z'), false)
	]);
	const skills = fixtureDoc('skill_group');
	await db.insert(entry).values({
		kind: 'skill_group',
		draft: skills,
		published: skills,
		publishedAt: at('2026-06-01T00:00:00Z')
	});
	return experience;
}

describe('sitemapContent', () => {
	it('lists published projects in display order with their publish time, and the latest per kind', async () => {
		await seed();
		const { projects, latest } = await sitemapContent();
		expect(projects).toEqual([
			{ slug: 'first', lastmod: at('2026-04-01T00:00:00Z') },
			{ slug: 'second', lastmod: at('2026-05-01T00:00:00Z') }
		]);
		expect(latest).toEqual({
			experience: at('2026-03-01T00:00:00Z'),
			project: at('2026-05-01T00:00:00Z'),
			skill_group: at('2026-06-01T00:00:00Z')
		});
	});
});

describe('sitemapContent project lastmod', () => {
	it('moves to the linked experience publish when that is later', async () => {
		await seed();
		await db
			.update(entry)
			.set({ publishedAt: at('2026-07-01T00:00:00Z') })
			.where(eq(entry.kind, 'experience'));
		const { projects } = await sitemapContent();
		expect(projects.map((p) => p.lastmod)).toEqual([
			at('2026-07-01T00:00:00Z'),
			at('2026-07-01T00:00:00Z')
		]);
	});
});

describe('discoveryProjects', () => {
	it('returns published projects in order, each with its linked experience', async () => {
		const experience = await seed();
		const projects = await discoveryProjects();
		expect(projects.map((p) => p.doc.slug)).toEqual(['first', 'second']);
		expect(projects[0].experience).toEqual(experience);
		expect(projects[0].publishedAt).toEqual(at('2026-04-01T00:00:00Z'));
	});

	it('finds one published slug, never an unpublished one', async () => {
		await seed();
		expect((await discoveryProjects('second')).map((p) => p.doc.slug)).toEqual(['second']);
		expect(await discoveryProjects('gone')).toEqual([]);
		expect(await discoveryProjects('nope')).toEqual([]);
	});
});
