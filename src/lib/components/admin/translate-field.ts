import { toast } from 'svelte-sonner';
import type { Localized } from '#lib/content/docs.ts';
import { translateToPtBr } from './translate.ts';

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
	const text = await translateToPtBr(en, kind);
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
