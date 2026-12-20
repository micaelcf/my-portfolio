<script lang="ts">
	import '#lib/content/visual.css';
	import { primeZoomFonts } from '#lib/components/ui/lightbox.ts';
	import { reducedMotionQuery } from '#lib/motion/preferences.ts';

	let { html, class: className }: { html: string; class?: string } = $props();

	/** Diagram packets travel with SMIL, which CSS can't stop: pause them for reduced motion. */
	function stillVisuals(prose: HTMLElement) {
		void html; // re-run when the rendered body changes
		const svgs = prose.querySelectorAll<SVGSVGElement>('svg.vz');
		for (const svg of svgs) {
			if (reducedMotionQuery.current) svg.pauseAnimations();
			else svg.unpauseAnimations();
		}
		// A visual opens in the viewer as an image, which needs the fonts inlined.
		if (svgs.length > 0) void primeZoomFonts();
	}
</script>

<!--
	The only {@html} in the app. `html` must be the output of `renderMarkdown`
	(#lib/content/markdown.ts), which sanitizes before highlighting.
-->
<div class={['prose', className]} {@attach stillVisuals}>
	<!-- eslint-disable-next-line svelte/no-at-html-tags -- sanitized by renderMarkdown -->
	{@html html}
</div>

<style>
	.prose {
		/* Code token colours (createCssVariablesTheme 'tokens'), dark by default. */
		--shiki-foreground: var(--fg);
		--shiki-background: var(--surface);
		--shiki-token-keyword: #ff7b72;
		--shiki-token-string: #a5d6ff;
		--shiki-token-string-expression: #7ee787;
		--shiki-token-constant: #79c0ff;
		--shiki-token-function: #d2a8ff;
		--shiki-token-parameter: #ffa657;
		--shiki-token-comment: #8b949e;
		--shiki-token-punctuation: var(--fg);
		--shiki-token-link: #a5d6ff;
		--callout-note: var(--accent-2);
		--callout-tip: var(--accent);
		--callout-warning: #e3b341;

		color: var(--fg);
		line-height: 1.7;
		overflow-wrap: break-word;
	}

	:global([data-theme='light']) .prose {
		--shiki-token-keyword: #cf222e;
		--shiki-token-string: #0a3069;
		--shiki-token-string-expression: #116329;
		--shiki-token-constant: #0550ae;
		--shiki-token-function: #8250df;
		--shiki-token-parameter: #953800;
		--shiki-token-comment: #59636e;
		--shiki-token-link: #0a3069;
		--callout-warning: #9a6700;
	}

	.prose > :global(* + *) {
		margin-top: 1.25em;
	}

	.prose :global(:is(h1, h2, h3, h4)) {
		line-height: 1.25;
		font-weight: 600;
		text-wrap: balance;
	}

	.prose :global(h1) {
		font-size: 2em;
	}

	.prose :global(h2) {
		margin-top: 2em;
		font-size: 1.5em;
	}

	.prose :global(h3) {
		margin-top: 1.75em;
		font-size: 1.25em;
	}

	.prose :global(a) {
		color: var(--accent);
		text-decoration: underline;
		text-underline-offset: 0.2em;
	}

	.prose :global(a:hover) {
		text-decoration-thickness: 2px;
	}

	.prose :global(strong) {
		font-weight: 600;
	}

	.prose :global(:is(ul, ol)) {
		padding-left: 1.5em;
	}

	.prose :global(ul) {
		list-style: disc;
	}

	.prose :global(ol) {
		list-style: decimal;
	}

	.prose :global(li + li) {
		margin-top: 0.375em;
	}

	.prose :global(.contains-task-list) {
		list-style: none;
		padding-left: 0;
	}

	.prose :global(.task-list-item input) {
		margin-right: 0.5em;
		accent-color: var(--accent);
	}

	.prose :global(blockquote) {
		border-left: 3px solid var(--border);
		padding-left: 1em;
		color: var(--muted);
	}

	.prose :global(.callout) {
		--callout: var(--callout-note);
		border-left: 3px solid var(--callout);
		border-radius: var(--radius-md);
		background: color-mix(in oklab, var(--callout) 10%, transparent);
		padding: 0.75em 1em;
	}

	.prose :global(.callout-tip) {
		--callout: var(--callout-tip);
	}

	.prose :global(.callout-warning) {
		--callout: var(--callout-warning);
	}

	.prose :global(.callout > * + *) {
		margin-top: 0.5em;
	}

	.prose :global(.callout-title) {
		color: var(--callout);
		font-weight: 600;
	}

	.prose :global(code) {
		font-family: var(--font-mono);
		font-size: 0.875em;
	}

	.prose :global(:not(pre) > code) {
		border-radius: var(--radius-sm);
		background: var(--surface-2);
		padding: 0.125em 0.375em;
	}

	.prose :global(pre) {
		overflow-x: auto;
		border: 1px solid var(--border);
		border-radius: var(--radius-lg);
		padding: 1em 1.25em;
		line-height: 1.6;
		tab-size: 2;
	}

	.prose :global(pre:focus-visible) {
		outline: 2px solid var(--accent);
		outline-offset: 2px;
	}

	.prose :global(img) {
		max-width: 100%;
		height: auto;
		border-radius: var(--radius-lg);
	}

	/* ```diagram / ```chart (#lib/content/visuals.ts): a card that opens the image viewer. */
	.prose :global(figure.visual) {
		margin-block: 2em;
	}

	.prose :global(.visual > [data-zoom]) {
		display: block;
		width: 100%;
		cursor: zoom-in;
		border: 1px solid var(--border);
		border-radius: var(--radius-lg);
		background: var(--surface);
		padding: clamp(0.75rem, 2.5vw, 1.5rem);
		transition: border-color 150ms;
	}

	.prose :global(.visual > [data-zoom]:hover) {
		border-color: color-mix(in oklab, var(--accent) 45%, var(--border));
	}

	.prose :global(.visual > [data-zoom]:focus-visible) {
		outline: 2px solid var(--accent);
		outline-offset: 2px;
	}

	.prose :global(.visual figcaption) {
		margin-top: 0.75em;
		color: var(--muted);
		font-size: 0.875em;
		text-wrap: pretty;
	}

	.prose :global(table) {
		width: 100%;
		border-collapse: collapse;
		font-variant-numeric: tabular-nums;
	}

	.prose :global(:is(th, td)) {
		border-bottom: 1px solid var(--border);
		padding: 0.5em 0.75em;
		text-align: left;
	}

	.prose :global(:is(th, td)[align='right']) {
		text-align: right;
	}

	.prose :global(:is(th, td)[align='center']) {
		text-align: center;
	}

	.prose :global(th) {
		font-weight: 600;
	}

	.prose :global(hr) {
		border: 0;
		border-top: 1px solid var(--border);
	}

	.prose :global(.footnotes) {
		margin-top: 3em;
		border-top: 1px solid var(--border);
		padding-top: 1em;
		color: var(--muted);
		font-size: 0.875em;
	}

	.prose :global(.sr-only) {
		position: absolute;
		width: 1px;
		height: 1px;
		overflow: hidden;
		clip-path: inset(50%);
		white-space: nowrap;
	}
</style>
