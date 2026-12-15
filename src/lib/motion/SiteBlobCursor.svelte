<!--
	Site-wide cursor: a fixed full-viewport `BlobCursor` (ink material, `--accent` color, React Bits
	demo defaults for everything else) that hides the native cursor on `<html>`. Text fields keep a
	native caret while it is mounted. Renders nothing on touch, under reduced motion, when
	`localStorage.cursor === 'off'`, or on `/admin`. Load it after idle so three.js stays out of the
	first-load JS.
-->
<script lang="ts">
	import type { Attachment } from 'svelte/attachments';
	import { createSubscriber } from 'svelte/reactivity';
	import BlobCursor from './BlobCursor.svelte';
	import { CURSOR_PREFERENCE_EVENT, cursorEnabled } from './cursor.ts';
	import { finePointerQuery, reducedMotionQuery } from './preferences.ts';

	interface Props {
		/** Current route pathname; the cursor never renders under `/admin`. */
		pathname: string;
	}

	let { pathname }: Props = $props();

	/** The last in-tab choice; it wins over storage, which may be unavailable (private mode). */
	let chosen: boolean | null = null;

	const preferenceChanged = createSubscriber((update) => {
		const onPreference = (event: Event) => {
			chosen = event instanceof CustomEvent ? event.detail === true : null;
			update();
		};
		const onStorage = (event: StorageEvent) => {
			if (event.key !== null && event.key !== 'cursor') return;
			chosen = null;
			update();
		};
		window.addEventListener(CURSOR_PREFERENCE_EVENT, onPreference);
		window.addEventListener('storage', onStorage);
		return () => {
			window.removeEventListener(CURSOR_PREFERENCE_EVENT, onPreference);
			window.removeEventListener('storage', onStorage);
		};
	});

	const enabled = $derived.by(() => {
		preferenceChanged();
		return chosen ?? cursorEnabled();
	});

	const admin = $derived(pathname === '/admin' || pathname.startsWith('/admin/'));
	const active = $derived(
		enabled && finePointerQuery.current && !reducedMotionQuery.current && !admin
	);

	/** Re-reads `--accent` whenever the theme toggle flips `data-theme` on `<html>`. */
	const themeChanged = createSubscriber((update) => {
		const observer = new MutationObserver(update);
		observer.observe(document.documentElement, {
			attributes: true,
			attributeFilter: ['data-theme']
		});
		return () => observer.disconnect();
	});

	const accent = $derived.by(() => {
		themeChanged();
		return getComputedStyle(document.documentElement).getPropertyValue('--accent').trim();
	});

	/** Scopes the text-field caret rule below to the time the blob hides the native cursor. */
	const markDocument: Attachment = () => {
		const html = document.documentElement;
		html.setAttribute('data-blob-cursor', '');
		return () => html.removeAttribute('data-blob-cursor');
	};
</script>

{#if active}
	<div class="site-blob-cursor" data-blob-cursor-layer aria-hidden="true" {@attach markDocument}>
		<BlobCursor material="ink" color={accent} cursorTarget={document.documentElement} />
	</div>
{/if}

<style>
	.site-blob-cursor {
		position: fixed;
		inset: 0;
		z-index: 60;
		pointer-events: none;
	}

	/* Base layer, so cursor utilities on a field (e.g. `cursor-not-allowed`) still win. */
	@layer base {
		:global(
			html[data-blob-cursor]
				:is(input, textarea, select, [contenteditable]:not([contenteditable='false']))
		) {
			cursor: auto;
		}
	}
</style>
