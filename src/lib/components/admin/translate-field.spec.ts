import { describe, expect, it, vi } from 'vite-plus/test';
import { splitSections } from './translate-field.ts';

vi.mock('svelte-sonner', () => ({ toast: { warning: vi.fn<() => void>() } }));
vi.mock('./translate.ts', () => ({ translateToPtBr: vi.fn<() => Promise<null>>() }));

describe('splitSections', () => {
	it('splits before each ## heading and joins back to the same text', () => {
		const md = 'Intro line.\n\n## One\n\nBody one.\n\n## Two\n\nBody two.\n';
		const sections = splitSections(md);

		expect(sections).toEqual([
			'Intro line.\n\n',
			'## One\n\nBody one.\n\n',
			'## Two\n\nBody two.\n'
		]);
		expect(sections.join('')).toBe(md);
	});

	it('never splits inside a fenced block, diagrams included', () => {
		const md =
			'## A\n\n```diagram x\n<svg viewBox="0 0 1 1">\n## not a heading\n</svg>\n```\n\n## B\n';
		const sections = splitSections(md);

		expect(sections).toHaveLength(2);
		expect(sections[0]).toContain('## not a heading');
		expect(sections.join('')).toBe(md);
	});

	it('### subheadings stay inside their section', () => {
		expect(splitSections('## A\n\n### a.1\n\ntext\n')).toHaveLength(1);
	});
});
