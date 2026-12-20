import { error, json } from '@sveltejs/kit';
import type { Config } from '@sveltejs/adapter-vercel';
import * as v from 'valibot';
import { requireOwner } from '#lib/server/auth/guard.ts';
import { getOpenAI } from '#lib/server/integrations.ts';
import type { RequestHandler } from './$types';

export const config: Config = { maxDuration: 60 };

const UPSTREAM_TIMEOUT_MS = 55_000;

const body = v.object({
	text: v.pipe(v.string(), v.nonEmpty(), v.maxLength(20_000)),
	kind: v.picklist(['plain', 'markdown'])
});

const completion = v.object({
	choices: v.pipe(v.array(v.object({ message: v.object({ content: v.string() }) })), v.minLength(1))
});

const INSTRUCTIONS = {
	plain:
		'Translate the user text from English to Brazilian Portuguese (pt-BR). Reply with the translation only, without quotes or comments. Keep proper nouns, product names and technical terms that are normally left in English.',
	markdown:
		'Translate the user Markdown from English to Brazilian Portuguese (pt-BR). Reply with the translated Markdown only. Preserve the Markdown structure exactly: headings, lists, links and their URLs, images, callout markers such as [!NOTE], and code blocks and inline code, which stay untranslated. Exception: in ```diagram and ```chart blocks, translate only the human-readable text (the caption after the block language, the label and sub attribute values, the text between SVG <text>/<tspan>/<title> tags, aria-label values, chart labels and the title: line) and write the numbers inside that text the Brazilian way (1.200, 0,5, R$ 10), as well as chart values after a | sign. Keep every tag, every other attribute (coordinates, sizes, path data), class, icon name and the word wide exactly as they are. Keep proper nouns, product names and technical terms that are normally left in English.'
} as const;

/**
 * One field EN → pt-BR through the configured OpenAI-compatible provider. The editor writes the
 * result into the pt-BR draft only. Provider failures become a sanitized 502: neither the API key
 * nor the provider's body ever reaches the response.
 */
export const POST: RequestHandler = async ({ request, fetch }) => {
	requireOwner();

	const input = v.safeParse(body, await request.json().catch(() => null));
	if (!input.success) error(400, 'Expected { text, kind: "plain" | "markdown" }');

	const openai = await getOpenAI();
	if (!openai) error(409, 'The OpenAI integration is not configured');

	let response: Response;
	try {
		response = await fetch(`${openai.baseUrl}/chat/completions`, {
			method: 'POST',
			headers: {
				authorization: `Bearer ${openai.apiKey}`,
				'content-type': 'application/json'
			},
			body: JSON.stringify({
				model: openai.model,
				messages: [
					{ role: 'system', content: INSTRUCTIONS[input.output.kind] },
					{ role: 'user', content: input.output.text }
				]
			}),
			signal: AbortSignal.timeout(UPSTREAM_TIMEOUT_MS)
		});
	} catch {
		error(502, 'The translation provider could not be reached');
	}
	if (!response.ok) {
		await response.body?.cancel();
		error(502, `The translation provider failed (HTTP ${response.status})`);
	}

	const parsed = v.safeParse(completion, await response.json().catch(() => null));
	if (!parsed.success) error(502, 'The translation provider sent an unexpected response');
	// An empty completion would silently wipe the pt-BR draft it is written into.
	const text = parsed.output.choices[0].message.content.trim();
	if (text === '') error(502, 'The translation provider returned an empty translation');
	return json({ text });
};
