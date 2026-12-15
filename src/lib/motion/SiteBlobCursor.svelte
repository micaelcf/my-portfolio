<!--
	Site-wide cursor: a fixed full-viewport `BlobCursor` (ink material painted in exactly `--accent`,
	half the React Bits default size, demo defaults for everything else) that trails the native
	cursor, which stays visible. Its goo reaches for the `data-goo` targets (primary buttons, toolkit
	chips, cards, the portrait blob) and flows behind them. While it shows, `<html>` carries
	`data-blob-cursor`, so hover styles can be designed for the liquid. Renders nothing on touch,
	under reduced motion, when `localStorage.cursor === 'off'`, or on `/admin`. Load it after idle
	so three.js stays out of the first-load JS.
-->
<script lang="ts">
	import { createSubscriber } from 'svelte/reactivity';
	import BlobCursor from './BlobCursor.svelte';
	import { CURSOR_PREFERENCE_EVENT, cursorEnabled } from './cursor.ts';
	import { GOO_SELECTOR } from './goo-targets.ts';
	import { finePointerQuery, reducedMotionQuery } from './preferences.ts';

	interface Props {
		/** Current route pathname; the cursor never renders under `/admin`. */
		pathname: string;
	}

	let { pathname }: Props = $props();

	/** Blob diameter (px): half of React Bits' 140 default. */
	const SIZE = 70;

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

	$effect(() => {
		if (!active) return;
		const html = document.documentElement;
		html.dataset.blobCursor = '';
		return () => delete html.dataset.blobCursor;
	});
</script>

{#if active}
	<div class="site-blob-cursor" data-blob-cursor-layer aria-hidden="true">
		<BlobCursor
			material="ink"
			color={accent}
			size={SIZE}
			hideCursor={false}
			toneMapped={false}
			attach={GOO_SELECTOR}
		/>
	</div>
{/if}

<style>
	.site-blob-cursor {
		position: fixed;
		inset: 0;
		z-index: 60;
		pointer-events: none;
	}
</style>
