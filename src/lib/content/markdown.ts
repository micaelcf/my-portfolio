import rehypeShikiFromHighlighter from '@shikijs/rehype/core';
import bash from '@shikijs/langs/bash';
import css from '@shikijs/langs/css';
import diff from '@shikijs/langs/diff';
import dockerfile from '@shikijs/langs/dockerfile';
import go from '@shikijs/langs/go';
import html from '@shikijs/langs/html';
import javascript from '@shikijs/langs/javascript';
import json from '@shikijs/langs/json';
import python from '@shikijs/langs/python';
import rust from '@shikijs/langs/rust';
import sql from '@shikijs/langs/sql';
import svelte from '@shikijs/langs/svelte';
import tsx from '@shikijs/langs/tsx';
import typescript from '@shikijs/langs/typescript';
import yaml from '@shikijs/langs/yaml';
import rehypeExternalLinks from 'rehype-external-links';
import rehypeSanitize, { defaultSchema, type Options as SanitizeSchema } from 'rehype-sanitize';
import rehypeStringify from 'rehype-stringify';
import remarkGfm from 'remark-gfm';
import remarkParse from 'remark-parse';
import remarkRehype from 'remark-rehype';
import { createCssVariablesTheme, createHighlighterCoreSync } from 'shiki/core';
import { createJavaScriptRegexEngine } from 'shiki/engine/javascript';
import type { Root as HastRoot } from 'hast';
import { unified } from 'unified';
import { SKIP, visit } from 'unist-util-visit';
import type { Locale } from '#lib/content/docs.ts';
import remarkCallout, { type CalloutLabels } from '#lib/content/remark-callout.ts';
import rehypeVisuals from '#lib/content/visuals.ts';

type Labels = {
	callouts: CalloutLabels;
	footnotes: string;
	back: (referenceIndex: number, rereferenceIndex: number) => string;
};

// Renderer-owned labels. Plain `.ts` is outside wuchale's extraction globs.
const t: Record<Locale, Labels> = {
	en: {
		callouts: { note: 'Note', tip: 'Tip', warning: 'Warning' },
		footnotes: 'Footnotes',
		back: (ref, reref) => `Back to reference ${ref + 1}${reref > 1 ? `-${reref}` : ''}`
	},
	'pt-BR': {
		callouts: { note: 'Nota', tip: 'Dica', warning: 'Atenção' },
		footnotes: 'Notas de rodapé',
		back: (ref, reref) => `Voltar à referência ${ref + 1}${reref > 1 ? `-${reref}` : ''}`
	}
};

const schema: SanitizeSchema = {
	...defaultSchema,
	clobberPrefix: '', // remark-rehype already prefixes footnote ids. Double prefix breaks links (remark-gfm#28)
	tagNames: [...(defaultSchema.tagNames ?? []), 'aside'],
	attributes: {
		...defaultSchema.attributes,
		aside: [['className', 'callout', /^callout-(note|tip|warning)$/]],
		p: [...(defaultSchema.attributes?.p ?? []), ['className', 'callout-title']],
		img: [...(defaultSchema.attributes?.img ?? []), 'loading', 'decoding']
	},
	protocols: { ...defaultSchema.protocols, src: ['https'] } // /media/... relative URLs remain allowed
};

const highlighter = createHighlighterCoreSync({
	themes: [createCssVariablesTheme({ name: 'tokens', variablePrefix: '--shiki-' })],
	langs: [
		typescript,
		javascript,
		svelte,
		tsx,
		json,
		bash,
		sql,
		go,
		python,
		rust,
		yaml,
		css,
		html,
		diff,
		dockerfile
	],
	// Pinned: 'auto' picks different regex features in Node and Chromium, which breaks parity.
	engine: createJavaScriptRegexEngine({ target: 'ES2024' })
});

/**
 * Wraps every image outside a link in `<button data-zoom>`, the trigger the case study opens its
 * image viewer from (the image's alt names it). An image inside a link keeps the link's action.
 */
function rehypeZoomableImages() {
	return (tree: HastRoot) => {
		visit(tree, 'element', (node, index, parent) => {
			if (node.tagName === 'a') return SKIP;
			if (node.tagName !== 'img' || parent === undefined || index === undefined) return;
			parent.children[index] = {
				type: 'element',
				tagName: 'button',
				properties: { type: 'button', dataZoom: true, ariaHasPopup: 'dialog' },
				children: [node]
			};
			return SKIP;
		});
	};
}

function createProcessor(labels: Labels) {
	return (
		unified()
			.use(remarkParse)
			.use(remarkGfm)
			.use(remarkCallout, { labels: labels.callouts })
			.use(remarkRehype, { footnoteLabel: labels.footnotes, footnoteBackLabel: labels.back })
			.use(rehypeSanitize, schema) // untrusted → safe; Shiki below runs on sanitized input
			.use(rehypeVisuals) // ```diagram / ```chart → figures; sanitizes their SVG itself
			.use(rehypeShikiFromHighlighter, highlighter, {
				theme: 'tokens',
				fallbackLanguage: 'text',
				addLanguageClass: true,
				// Per line. Shiki's 500 ms default trips on a cold instance or a loaded machine, where
				// a language's first line also compiles its regexes: the line's rest comes out
				// uncoloured and the next lines are tokenized from the wrong grammar state. 5 s never
				// trips on real code and still bounds a pathological line.
				tokenizeTimeLimit: 5000
			})
			// The renderer is isomorphic and cannot read ORIGIN, so every absolute http(s)
			// (or protocol-relative) link counts as external; relative links stay internal.
			.use(rehypeExternalLinks, { rel: ['noopener', 'noreferrer'], target: '_blank' })
			.use(rehypeZoomableImages) // trusted: after sanitize, which would strip the button
			.use(rehypeStringify)
			.freeze()
	);
}

const processors = {
	en: createProcessor(t.en),
	'pt-BR': createProcessor(t['pt-BR'])
} satisfies Record<Locale, unknown>;

/** Markdown → sanitized, highlighted HTML. Synchronous and identical on server and browser. */
export function renderMarkdown(md: string, locale: Locale): string {
	return String(processors[locale].processSync(md));
}
