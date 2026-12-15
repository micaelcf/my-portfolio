import { describe, expect, it } from 'vite-plus/test';
import * as v from 'valibot';
import { draftSchemas, emptyDoc, type EntryKind } from '#lib/content/docs.ts';

const KINDS: EntryKind[] = [
	'project',
	'experience',
	'education',
	'certification',
	'skill_group',
	'profile',
	'testimonial'
];

describe('draft schemas', () => {
	it.each(KINDS)('accept emptyDoc(%s)', (kind) => {
		const result = v.safeParse(draftSchemas[kind], emptyDoc(kind));
		expect(result.issues).toBeUndefined();
		expect(result.success).toBe(true);
	});

	it('reject a project with visibility "secret"', () => {
		const doc = { ...emptyDoc('project'), visibility: 'secret' };
		const result = v.safeParse(draftSchemas.project, doc);
		expect(result.success).toBe(false);
		expect(result.issues?.[0].path?.map((p) => p.key)).toEqual(['visibility']);
	});

	it('emptyDoc returns a fresh object on every call', () => {
		const a = emptyDoc('project');
		a.stack.push('svelte');
		a.title.en = 'changed';
		expect(emptyDoc('project').stack).toEqual([]);
		expect(emptyDoc('project').title.en).toBe('');
	});
});
