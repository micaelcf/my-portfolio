<!--
	Back-to-top button for every public page: fixed bottom-right (clear of the safe area and of the
	pt hint), shown once the visitor is more than a viewport down. A goo target, so the blob cursor's
	liquid bridges into it. The root's `scroll-behavior` makes the trip smooth, instant under
	reduced motion. Focus restarts from the top of the page, as after a fresh load, so the next Tab
	lands on the skip link instead of somewhere down the page. Client-only: without scripting it
	could do nothing, so the server never renders it.
-->
<script lang="ts">
	import { magnetic } from '#lib/motion/magnetic.ts';
	import ArrowUpIcon from '~icons/mingcute/arrow-up-line';

	/** Zero until mounted (the server knows no window): nothing renders before that. */
	let innerHeight = $state(0);
	let scrollY = $state(0);

	const shown = $derived(scrollY > innerHeight);

	function toTop() {
		window.scrollTo(0, 0);
		// The button disappears under focus: hand focus to the document start (what a navigation does).
		document.body.tabIndex = -1;
		document.body.focus({ preventScroll: true });
		document.body.removeAttribute('tabindex');
	}
</script>

<svelte:window bind:scrollY bind:innerHeight />

<!-- Hidden: inert and not a goo target, so neither focus nor the blob finds it. -->
{#if innerHeight > 0}
	<button
		type="button"
		class={[
			'scroll-top fixed right-4 z-40 inline-flex size-12 items-center justify-center rounded-full bg-accent text-on-accent sm:right-6',
			{ shown }
		]}
		aria-label="Back to top"
		inert={!shown}
		data-goo={shown ? '' : undefined}
		onclick={toTop}
		use:magnetic
	>
		<ArrowUpIcon aria-hidden="true" class="size-5" />
	</button>
{/if}

<style>
	.scroll-top {
		bottom: max(1rem, calc(env(safe-area-inset-bottom) + 0.75rem));
		opacity: 0;
		pointer-events: none;
		transform: translateY(0.75rem) scale(0.9);
		box-shadow: 0 10px 24px -12px color-mix(in srgb, var(--accent) 80%, transparent);
	}

	.scroll-top.shown {
		opacity: 1;
		pointer-events: auto;
		transform: none;
	}

	/* The pt hint takes the bottom edge (full width on phones, bottom-right from `sm`): sit above it. */
	:global(html:has([data-pt-hint])) .scroll-top {
		bottom: max(6.5rem, calc(env(safe-area-inset-bottom) + 6.25rem));
	}

	@media (min-width: 40rem) {
		.scroll-top {
			bottom: max(1.5rem, calc(env(safe-area-inset-bottom) + 1rem));
		}

		:global(html:has([data-pt-hint])) .scroll-top {
			bottom: 6.5rem;
		}
	}

	@media (prefers-reduced-motion: no-preference) {
		.scroll-top {
			transition:
				opacity 0.25s,
				transform 0.35s cubic-bezier(0.34, 1.56, 0.64, 1);
		}
	}
</style>
