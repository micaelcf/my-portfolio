<!--
	Scoped ink cursor: a soft disc that trails the pointer, shown only over `[data-cursor-zone]`
	and hidden over links, controls and body text inside a zone. The native cursor is never hidden.
	Renders nothing on touch, under reduced motion, when `localStorage.cursor === 'off'`, or on
	`/admin`. Mount it once, after idle, from the root layout.
-->
<script lang="ts">
	import { CURSOR_PREFERENCE_EVENT, cursorEnabled } from './cursor.ts';
	import { finePointerQuery, reducedMotionQuery } from './preferences.ts';

	interface Props {
		/** Current route pathname; the cursor never renders under `/admin`. */
		pathname: string;
	}

	let { pathname }: Props = $props();

	/** Elements inside a zone over which the ink fades out. */
	const HIDE_OVER =
		'a, button, input, textarea, select, label, summary, [contenteditable=""], [contenteditable="true"], [role="button"], [role="link"], [role="textbox"], p, li, [data-cursor-hide]';

	let enabled = $state(false);
	let visible = $state(false);
	let layer = $state<HTMLElement>();

	const admin = $derived(pathname === '/admin' || pathname.startsWith('/admin/'));
	const active = $derived(
		enabled && finePointerQuery.current && !reducedMotionQuery.current && !admin
	);

	$effect(() => {
		enabled = cursorEnabled();
		const onPreference = (event: Event) => {
			enabled = event instanceof CustomEvent ? event.detail === true : cursorEnabled();
		};
		const onStorage = (event: StorageEvent) => {
			if (event.key === null || event.key === 'cursor') enabled = cursorEnabled();
		};
		window.addEventListener(CURSOR_PREFERENCE_EVENT, onPreference);
		window.addEventListener('storage', onStorage);
		return () => {
			window.removeEventListener(CURSOR_PREFERENCE_EVENT, onPreference);
			window.removeEventListener('storage', onStorage);
		};
	});

	$effect(() => {
		if (!active || !layer) return;
		const el = layer;
		const target = { x: 0, y: 0 };
		const pos = { x: 0, y: 0 };
		let frame = 0;
		let placed = false;

		const render = () => {
			el.style.transform = `translate3d(${pos.x}px, ${pos.y}px, 0) translate(-50%, -50%)`;
		};

		const step = () => {
			pos.x += (target.x - pos.x) * 0.22;
			pos.y += (target.y - pos.y) * 0.22;
			render();
			const settled = Math.abs(target.x - pos.x) < 0.3 && Math.abs(target.y - pos.y) < 0.3;
			frame = settled || document.visibilityState !== 'visible' ? 0 : requestAnimationFrame(step);
		};

		const onMove = (event: PointerEvent) => {
			target.x = event.clientX;
			target.y = event.clientY;
			if (!placed) {
				placed = true;
				pos.x = target.x;
				pos.y = target.y;
				render();
			}
			const node = event.target instanceof Element ? event.target : null;
			const zone = node?.closest('[data-cursor-zone]');
			const hideOver = node?.closest(HIDE_OVER);
			visible = !!zone && !(hideOver && zone.contains(hideOver));
			if (!frame) frame = requestAnimationFrame(step);
		};

		const onLeave = () => (visible = false);

		window.addEventListener('pointermove', onMove, { passive: true });
		document.documentElement.addEventListener('pointerleave', onLeave);
		return () => {
			window.removeEventListener('pointermove', onMove);
			document.documentElement.removeEventListener('pointerleave', onLeave);
			if (frame) cancelAnimationFrame(frame);
			visible = false;
		};
	});
</script>

{#if active}
	<div
		bind:this={layer}
		class="ink"
		data-ink-cursor
		data-visible={visible}
		aria-hidden="true"
	></div>
{/if}

<style>
	.ink {
		position: fixed;
		top: 0;
		left: 0;
		z-index: 60;
		width: 2rem;
		height: 2rem;
		border-radius: 50%;
		background: var(--accent);
		pointer-events: none;
		opacity: 0;
		visibility: hidden;
		transition:
			opacity 0.18s ease,
			visibility 0s linear 0.18s,
			width 0.2s ease,
			height 0.2s ease;
		will-change: transform;
	}

	.ink[data-visible='true'] {
		opacity: 0.45;
		visibility: visible;
		transition:
			opacity 0.18s ease,
			visibility 0s;
	}
</style>
