import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vite-plus/test';

type Theme = 'dark' | 'light';

const css = readFileSync(new URL('../routes/layout.css', import.meta.url), 'utf8').replace(
	/\/\*[\s\S]*?\*\//g,
	''
);

/** Custom properties declared in each innermost rule whose selector names `[data-theme=<theme>]`. */
function tokensFor(theme: Theme): Map<string, string> {
	const tokens = new Map<string, string>();
	const selectorPattern = new RegExp(`\\[data-theme=(['"]?)${theme}\\1\\]`);
	for (const [, selector, body] of css.matchAll(/([^{}]+)\{([^{}]*)\}/g)) {
		// Only plain theme rules (`[data-theme=x]`, optionally with `:root`), not descendant rules.
		const parts = selector.split(',').map((part) => part.trim());
		if (!parts.some((part) => selectorPattern.test(part) && !/\s/.test(part))) continue;
		for (const [, name, value] of body.matchAll(/(--[\w-]+)\s*:\s*([^;]+);/g)) {
			tokens.set(name, value.trim());
		}
	}
	return tokens;
}

function channel(hex: string, offset: number): number {
	const value = Number.parseInt(hex.slice(offset, offset + 2), 16) / 255;
	return value <= 0.04045 ? value / 12.92 : ((value + 0.055) / 1.055) ** 2.4;
}

function luminance(hex: string): number {
	expect(hex, `${hex} must be a 6-digit hex colour`).toMatch(/^#[0-9a-f]{6}$/i);
	return 0.2126 * channel(hex, 1) + 0.7152 * channel(hex, 3) + 0.0722 * channel(hex, 5);
}

function contrast(a: string, b: string): number {
	const [hi, lo] = [luminance(a), luminance(b)].sort((x, y) => y - x);
	return (hi + 0.05) / (lo + 0.05);
}

describe('contrast helper', () => {
	it('matches the WCAG reference values', () => {
		expect(contrast('#000000', '#ffffff')).toBeCloseTo(21, 5);
		expect(contrast('#777777', '#ffffff')).toBeCloseTo(4.48, 2);
		expect(contrast('#ffffff', '#ffffff')).toBe(1);
	});
});

const pairs: [fg: string, bg: string, min: number][] = [
	['--fg', '--bg', 4.5],
	['--muted', '--bg', 4.5],
	['--muted', '--surface', 4.5],
	['--on-accent', '--accent', 4.5],
	['--accent', '--bg', 3],
	['--faint', '--bg', 4.5],
	['--faint', '--surface', 4.5]
];

describe.each<Theme>(['dark', 'light'])('%s theme tokens in layout.css', (theme) => {
	const tokens = tokensFor(theme);

	it.each(pairs)('%s on %s ≥ %d:1', (fg, bg, min) => {
		const fgValue = tokens.get(fg);
		const bgValue = tokens.get(bg);
		expect(fgValue, `${fg} is defined for ${theme}`).toBeDefined();
		expect(bgValue, `${bg} is defined for ${theme}`).toBeDefined();
		expect(contrast(fgValue!, bgValue!)).toBeGreaterThanOrEqual(min);
	});
});
