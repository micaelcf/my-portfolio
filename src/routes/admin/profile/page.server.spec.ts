import { describe, expect, it, vi } from 'vite-plus/test';
import type { EntryRow } from '#lib/remote/admin-content.remote.ts';
import { load } from './+page.server.ts';
import type { PageServerLoadEvent } from './$types';

const { projects } = vi.hoisted(() => ({
	projects: [
		{ id: 'live', status: 'published' },
		{ id: 'live-with-edits', status: 'changed' },
		{ id: 'never-published', status: 'draft' }
	].map((p) => ({ ...p, kind: 'project', label: p.id, position: 0, featured: false }))
}));

vi.mock('#lib/remote/admin-content.remote.ts', () => ({
	listEntries: ({ kind }: { kind: EntryRow['kind'] }) =>
		Promise.resolve(kind === 'project' ? projects : []),
	experienceOptions: () => Promise.resolve([]),
	getEntry: vi.fn<() => void>()
}));
vi.mock('#lib/remote/admin-media.remote.ts', () => ({
	getResumes: () => Promise.resolve({ en: null, 'pt-BR': null })
}));

describe('admin profile load', () => {
	it('counts every project with a published version, as the home page does', async () => {
		expect(await load({} as PageServerLoadEvent)).toMatchObject({
			home: { publishedProjectCount: 2 }
		});
	});
});
