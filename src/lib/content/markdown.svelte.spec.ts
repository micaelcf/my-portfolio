import { describe, expect, it } from 'vite-plus/test';
import { renderMarkdown } from '#lib/content/markdown.ts';
import fixture from './__fixtures__/case-study.md?raw';
import expected from './__fixtures__/case-study.html?raw';

describe('renderMarkdown in the browser', () => {
	it('parity', () => {
		expect(renderMarkdown(fixture, 'en')).toBe(expected);
	});
});
