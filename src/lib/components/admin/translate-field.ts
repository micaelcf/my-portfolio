import { toast } from 'svelte-sonner';
import type { Localized } from '#lib/content/docs.ts';
import { translateToPtBr } from './translate.ts';

/** Under this a Markdown body goes in one request; above it, one request per `##` section. */
const SINGLE_REQUEST_CHARS = 6_000;

/**
 * Splits Markdown before each `## ` heading that sits outside a fenced block, keeping every
 * character, so the translated sections join back into the same structure.
 */
export function splitSections(markdown: string): string[] {
	const sections: string[] = [];
	let fence: string | null = null;
	let current = '';
	for (const line of markdown.split(/(?<=\n)/)) {
		const marker = /^(`{3,}|~{3,})/.exec(line)?.[1];
		if (marker && (fence === null || marker.startsWith(fence)))
			fence = fence === null ? marker : null;
		if (fence === null && line.startsWith('## ') && current !== '') {
			sections.push(current);
			current = '';
		}
		current += line;
	}
	if (current !== '') sections.push(current);
	return sections;
}

/** Each section translated on its own (whitespace-only ones pass through), in parallel. */
async function translateMarkdown(markdown: string): Promise<string | null> {
	if (markdown.length <= SINGLE_REQUEST_CHARS) return translateToPtBr(markdown, 'markdown');
	const sections = splitSections(markdown);
	const translated = await Promise.all(
		sections.map(async (section) => {
			if (section.trim() === '') return section;
			const text = await translateToPtBr(section.trim(), 'markdown');
			if (text === null) return null;
			// The provider trims: put back the blank lines that separate sections.
			const trailing = /\s*$/.exec(section)?.[0] ?? '';
			return text + trailing;
		})
	);
	return translated.includes(null) ? null : translated.join('');
}

/**
 * Fills `target`'s pt-BR from its EN, writing into the object the request started from, and only
 * if neither locale changed while it was pending: a stale translation never replaces newer text.
 * Resolves true once the pt-BR text was written. Never saves.
 */
export async function translateField(
	target: Localized<string>,
	kind: 'plain' | 'markdown',
	label: string
): Promise<boolean> {
	const { en, 'pt-BR': ptBr } = target;
	const text = kind === 'markdown' ? await translateMarkdown(en) : await translateToPtBr(en, kind);
	if (text === null) return false;
	if (target.en !== en || target['pt-BR'] !== ptBr) {
		toast.warning(`${label}: the translation was discarded`, {
			description: 'The text changed while it was being translated. Translate again.'
		});
		return false;
	}
	target['pt-BR'] = text;
	return true;
}
