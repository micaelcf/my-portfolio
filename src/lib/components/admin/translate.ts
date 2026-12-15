import * as v from 'valibot';
import { toast } from 'svelte-sonner';

/** Never an empty text: it would overwrite the pt-BR draft with nothing. */
const translated = v.object({ text: v.pipe(v.string(), v.trim(), v.nonEmpty()) });

/**
 * EN → pt-BR for one field through `POST /api/admin/translate`. Returns `null` after toasting the
 * reason when it fails. Never saves anything: the caller writes the text into the draft form.
 */
export async function translateToPtBr(
	text: string,
	kind: 'plain' | 'markdown'
): Promise<string | null> {
	try {
		const response = await fetch('/api/admin/translate', {
			method: 'POST',
			headers: { 'content-type': 'application/json', accept: 'application/json' },
			body: JSON.stringify({ text, kind })
		});
		if (response.ok) {
			const result = v.safeParse(translated, await response.json());
			if (result.success) return result.output.text;
			toast.error('The translation came back empty. Try again.');
			return null;
		}
		toast.error(
			response.status === 409
				? 'Translation is not configured: add the OpenAI integration first'
				: response.status === 502
					? 'The translation provider failed. Try again later.'
					: `Translation failed (HTTP ${response.status})`
		);
	} catch {
		toast.error('Translation failed: the server could not be reached');
	}
	return null;
}
