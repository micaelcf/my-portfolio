<!--
	A number that counts up from 0 (ease-out) the first time it scrolls into view. The server renders
	the final value for no-JS visitors and crawlers; with scripting on, CSS keeps it invisible until
	hydration has reset it to 0, so a JS visitor never sees the final number flash first. Reduced
	motion shows the final value at once.
-->
<script lang="ts">
	import { untrack } from 'svelte';
	import { cubicOut } from 'svelte/easing';
	import { Tween } from 'svelte/motion';
	import type { Locale } from '#lib/i18n/locale.ts';
	import { prefersReducedMotion, reducedMotionQuery } from '#lib/motion/preferences.ts';

	interface Props {
		value: number;
		locale: Locale;
		/** Appended to the number, e.g. `+`. */
		suffix?: string;
		/** Stagger before the count starts once visible, ms. */
		delay?: number;
		class?: string;
	}

	let { value, locale, suffix = '', delay = 0, class: className }: Props = $props();

	const DURATION_MS = 1400;

	// Starts on the final value so server and hydration render the same text.
	const tween = new Tween(
		untrack(() => value),
		{ easing: cubicOut }
	);
	const format = $derived(new Intl.NumberFormat(locale, { maximumFractionDigits: 0 }));

	let ready = $state(false);
	let visible = $state(false);

	/** On mount: reset to 0 (unless reduced motion), then wait for the first intersection. */
	function arm(node: HTMLElement) {
		if (prefersReducedMotion()) {
			ready = true;
			visible = true;
			return;
		}
		void tween.set(0, { duration: 0 });
		ready = true;
		const observer = new IntersectionObserver((entries) => {
			if (!entries.some((entry) => entry.isIntersecting)) return;
			visible = true;
			observer.disconnect();
		});
		observer.observe(node);
		return () => observer.disconnect();
	}

	$effect(() => {
		if (!visible) return;
		void tween.set(
			value,
			reducedMotionQuery.current ? { duration: 0 } : { duration: DURATION_MS, delay }
		);
	});
</script>

<span
	{@attach arm}
	class={['count tabular-nums', className]}
	data-count-up
	data-ready={ready || undefined}>{format.format(Math.round(tween.current))}{suffix}</span
>

<style>
	/* Until hydration resets it to 0, a JS visitor sees nothing rather than the final value. The
	   delayed reveal only fires if the page never hydrates (a failed script load). */
	@media (scripting: enabled) and (prefers-reduced-motion: no-preference) {
		.count:not([data-ready]) {
			visibility: hidden;
			animation: reveal 0s linear 4s forwards;
		}
	}

	@keyframes reveal {
		to {
			visibility: visible;
		}
	}
</style>
