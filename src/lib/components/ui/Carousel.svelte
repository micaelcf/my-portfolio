<!--
	Carousel: cards on a spring with tilt, slide, scale, fade or cube transitions, momentum drag,
	wheel and keyboard navigation, autoplay with a timer indicator.

	Svelte 5 port of React Bits "Carousel" by David Haz (https://reactbits.dev), from
	`src/ts-default/Components/Carousel/Carousel.tsx` + `Carousel.css` at DavidHDev/react-bits.
	React Bits is licensed MIT + Commons Clause
	(https://github.com/DavidHDev/react-bits/blob/main/LICENSE.md).

	Parity: every prop, default, clamp, constant (STIFFNESS, DAMPING), the pose maths, spring
	integration, drag/flick, wheel, keys, pause rules and a11y match upstream. `class`/`style`
	replace `className`/`style` (`style` is a string appended after the theme, so it overrides the
	`--carousel-*` variables). Item text is a string and `icon` a component; upstream's
	`ReactElement` entries become the `card` snippet, which renders every entry as a custom card.
	Chevrons and demo icons are MingCute instead of Hugeicons.

	One additive control: with autoplay, a Pause/Play button after the indicators stops autoplay
	until pressed again (WCAG 2.2.2); hover, focus and leaving never resume it. While stopped, slide
	changes are announced (`aria-live="polite"`), as without autoplay.
	One additive prop: `fit` (default false). When true (and not `round`) the card height is the
	tallest card's natural content height at the current card width instead of `width / aspectRatio`,
	so variable-length content never clips. The slides then share one CSS grid cell, so the browser
	measures them (also on the server-rendered page, before hydration).
	One additive prop: `label` (default "Carousel"), the region's accessible name.
	One sizing deviation: dot and bar buttons are 24 px targets (WCAG 2.5.8), not 20 px.
	One styling deviation: the keyboard focus ring is drawn on the focusable root, not its stage.
	Props, themes, constants and the pose maths live in `carousel.ts`.
-->
<script lang="ts">
	import { untrack } from 'svelte';
	import { prefersReducedMotion } from '#lib/motion/preferences.ts';
	import LeftIcon from '~icons/mingcute/left-line';
	import PauseIcon from '~icons/mingcute/pause-line';
	import PlayIcon from '~icons/mingcute/play-line';
	import RightIcon from '~icons/mingcute/right-line';
	import {
		DAMPING,
		DEFAULT_ITEMS,
		EFFECTS,
		STIFFNESS,
		THEMES,
		band,
		clamp,
		edgeMask,
		keyOf,
		nearest,
		pose,
		wrap
	} from './carousel.ts';
	import type { CarouselItem, CarouselProps, Engine, EngineState, Settings } from './carousel.ts';

	let {
		items = DEFAULT_ITEMS,
		card,
		baseWidth = 300,
		aspectRatio = 1.25,
		peek = 0,
		gap = 16,
		radius = 12,
		frame = true,
		effect: effectName = 'tilt',
		indicator = 'dots',
		arrows = false,
		autoplay = false,
		autoplayDelay = 3000,
		pauseOnHover = false,
		loop = false,
		draggable = true,
		round = false,
		initialIndex = 0,
		theme = 'dark',
		fit = false,
		label = 'Carousel',
		onChange,
		class: className = '',
		style = ''
	}: CarouselProps & { label?: string } = $props();

	let root: HTMLDivElement;
	let stage: HTMLDivElement;
	let viewport: HTMLDivElement;
	let counter = $state<HTMLSpanElement>();
	const slides: HTMLDivElement[] = [];
	const shades: HTMLSpanElement[] = [];
	const fills: HTMLSpanElement[] = [];
	let engine: Engine | null = null;

	const count = $derived(items.length);
	const mode = $derived(EFFECTS.includes(effectName) ? effectName : 'tilt');
	const stacked = $derived(mode === 'fade' || mode === 'cube');
	const ratio = $derived(clamp(aspectRatio, 0.3, 4));
	const maxWidth = $derived(
		typeof baseWidth === 'number' && round && frame
			? 20 + (baseWidth - 20) * Math.min(1, 1 / ratio)
			: baseWidth
	);
	let width = $state(
		untrack(() => (typeof maxWidth === 'number' ? maxWidth - (frame ? 20 : 0) : 300))
	);
	let active = $state(
		untrack(() => clamp(Math.round(initialIndex), 0, Math.max(0, items.length - 1)))
	);
	let reported = untrack(() => active);
	let previous = untrack(() => active);
	/** Autoplay stopped by the Pause control; only Play resumes it. */
	let stopped = $state(false);

	const side = $derived(stacked || (round && frame) ? 0 : clamp(peek, 0, width * 0.2));
	const slot = $derived(Math.max(40, width - side * 2));
	const diameter = $derived(frame ? slot : Math.min(slot, slot / ratio));
	const cardWidth = $derived(round ? diameter : slot);
	const cardHeight = $derived(round ? diameter : slot / ratio);
	const fitted = $derived(fit && !round);
	const clipped = $derived(!frame && !stacked);
	const bleed = $derived(clipped ? Math.round(Math.min(48, cardWidth * 0.12)) : 0);
	const inset = $derived(bleed + (width - cardWidth) / 2);
	/** Upstream's `settingsRef`: the engine reads the current value. */
	const settings: Settings = $derived({
		count,
		mode,
		width,
		bleed,
		inset,
		cardWidth,
		span: cardWidth + Math.max(0, gap),
		loop: loop && count > 1,
		autoplay: autoplay && count > 1,
		autoplayDelay: Math.max(600, autoplayDelay),
		pauseOnHover,
		draggable: draggable && count > 1,
		bars: indicator === 'bars',
		shade: theme === 'light' ? 0.3 : 0.6
	});

	/** Upstream's mount effect: runs once; the engine reads `settings` live. */
	$effect(() =>
		untrack(() => {
			const reduce = prefersReducedMotion();
			const state: EngineState = {
				p: active,
				v: 0,
				target: active,
				shown: active,
				elapsed: 0,
				hovered: false,
				focused: false,
				visible: true,
				drag: null,
				wheeling: false,
				wheelTimer: 0,
				suppress: false,
				last: 0
			};
			let raf = 0;
			let alive = true;

			const unit = (s: Settings) => (s.mode === 'fade' || s.mode === 'cube' ? s.cardWidth : s.span);
			const limit = (s: Settings, value: number) => (s.loop ? value : clamp(value, 0, s.count - 1));

			const apply = () => {
				const s = settings;
				for (let i = 0; i < s.count; i++) {
					const slide = slides[i];
					if (!slide) continue;
					const next = pose(i, state.p, s);
					slide.style.transform = next.transform;
					slide.style.opacity = String(next.opacity);
					slide.style.visibility = next.visible ? 'visible' : 'hidden';
					slide.style.zIndex = String(next.layer);
					slide.style.setProperty('--carousel-focus', String(next.focus));
					const shade = shades[i];
					if (shade) shade.style.opacity = String(next.shade);
				}
				if (!s.bars) return;
				const progress = s.autoplay ? clamp(state.elapsed / s.autoplayDelay, 0, 1) : 1;
				for (let i = 0; i < s.count; i++) {
					const fill = fills[i];
					if (fill)
						fill.style.transform = `scaleX(${i < state.shown ? 1 : i === state.shown ? progress : 0})`;
				}
			};

			const announce = () => {
				const s = settings;
				if (!s.count) return;
				const index = s.loop
					? wrap(Math.round(state.target), s.count)
					: clamp(Math.round(state.target), 0, s.count - 1);
				if (index === state.shown) return;
				state.shown = index;
				active = index;
			};

			const paused = (s: Settings) =>
				stopped ||
				(s.pauseOnHover && state.hovered) ||
				state.focused ||
				Boolean(state.drag) ||
				state.wheeling ||
				!state.visible ||
				document.hidden;

			const tick = (now: number) => {
				raf = 0;
				if (!alive) return;
				const s = settings;
				const dt = state.last ? Math.min(0.05, (now - state.last) / 1000) : 1 / 60;
				state.last = now;
				let busy = false;
				if (!state.drag?.moved && !state.wheeling) {
					if (reduce) {
						state.p = state.target;
						state.v = 0;
					} else {
						const steps = Math.ceil(dt * 240);
						const h = dt / steps;
						for (let k = 0; k < steps; k++) {
							state.v += (STIFFNESS * (state.target - state.p) - DAMPING * state.v) * h;
							state.p += state.v * h;
						}
						if (Math.abs(state.target - state.p) < 0.0004 && Math.abs(state.v) < 0.004) {
							state.p = state.target;
							state.v = 0;
						} else {
							busy = true;
						}
					}
					if (!busy && s.loop && s.count) {
						state.target = wrap(Math.round(state.target), s.count);
						state.p = state.target;
					}
				}
				if (s.autoplay && !paused(s)) {
					state.elapsed += dt * 1000;
					if (state.elapsed >= s.autoplayDelay) step(1, true);
					busy = true;
				}
				apply();
				if (busy) raf = requestAnimationFrame(tick);
				else state.last = 0;
			};

			const wake = () => {
				if (!raf && alive) raf = requestAnimationFrame(tick);
			};

			const moveTo = (target: number) => {
				state.target = target;
				state.elapsed = 0;
				announce();
				apply();
				wake();
			};

			const step = (direction: number, auto = false) => {
				const s = settings;
				if (s.count < 2) return;
				let next = Math.round(state.target) + direction;
				if (!s.loop) {
					if (auto && next > s.count - 1) next = 0;
					next = clamp(next, 0, s.count - 1);
				}
				moveTo(next);
			};

			const goTo = (index: number) => {
				const s = settings;
				if (!s.count) return;
				const goal = clamp(Math.round(index), 0, s.count - 1);
				const current = Math.round(state.target);
				moveTo(s.loop ? current + nearest(goal - wrap(current, s.count), s.count) : goal);
			};

			const onPointerDown = (event: PointerEvent) => {
				if (!settings.draggable || (event.pointerType === 'mouse' && event.button !== 0)) return;
				state.drag = {
					id: event.pointerId,
					x: event.clientX,
					y: event.clientY,
					p: state.p,
					from: 0,
					moved: false,
					samples: []
				};
			};

			const onPointerMove = (event: PointerEvent) => {
				const drag = state.drag;
				if (!drag || event.pointerId !== drag.id) return;
				const s = settings;
				if (!drag.moved) {
					const dx = event.clientX - drag.x;
					const dy = event.clientY - drag.y;
					if (Math.abs(dx) < 6 && Math.abs(dy) < 6) return;
					if (Math.abs(dy) > Math.abs(dx)) {
						state.drag = null;
						return;
					}
					drag.moved = true;
					drag.x = event.clientX;
					drag.p = state.p;
					drag.from = Math.round(state.target);
					viewport.setPointerCapture?.(event.pointerId);
					viewport.dataset.dragging = 'true';
				}
				const raw = drag.p - (event.clientX - drag.x) / unit(s);
				state.p = s.loop ? raw : band(raw, s.count - 1);
				state.v = 0;
				state.target = Math.round(limit(s, state.p));
				drag.samples.push([event.timeStamp, event.clientX]);
				if (drag.samples.length > 8) drag.samples.shift();
				announce();
				apply();
			};

			const onPointerUp = (event: PointerEvent) => {
				const drag = state.drag;
				if (!drag || event.pointerId !== drag.id) return;
				state.drag = null;
				delete viewport.dataset.dragging;
				if (!drag.moved) {
					wake();
					return;
				}
				state.suppress = true;
				window.setTimeout(() => {
					state.suppress = false;
				}, 0);
				const s = settings;
				const sample: [number, number] = drag.samples.find(
					([time]) => event.timeStamp - time < 90
				) ?? [event.timeStamp, event.clientX];
				const elapsed = Math.max(16, event.timeStamp - sample[0]);
				const velocity = clamp(((sample[1] - event.clientX) / elapsed) * (1000 / unit(s)), -12, 12);
				const travelled = state.p - drag.from;
				let target = Math.round(state.p + velocity * 0.2);
				if (target === drag.from) {
					if (Math.abs(velocity) > 0.8) target += Math.sign(velocity);
					else if (Math.abs(travelled) > 0.18) target += Math.sign(travelled);
				}
				if (!s.loop) target = clamp(target, 0, s.count - 1);
				const inside = s.loop || (state.p >= 0 && state.p <= s.count - 1);
				state.v = inside ? velocity : 0;
				moveTo(target);
			};

			const onClickCapture = (event: MouseEvent) => {
				if (!state.suppress) return;
				event.preventDefault();
				event.stopPropagation();
				state.suppress = false;
			};

			const onWheel = (event: WheelEvent) => {
				const s = settings;
				if (!s.draggable || Math.abs(event.deltaX) <= Math.abs(event.deltaY)) return;
				event.preventDefault();
				const raw = state.p + event.deltaX / unit(s);
				state.p = s.loop ? raw : clamp(raw, -0.15, s.count - 0.85);
				state.v = 0;
				state.wheeling = true;
				state.target = Math.round(limit(s, state.p));
				announce();
				apply();
				window.clearTimeout(state.wheelTimer);
				state.wheelTimer = window.setTimeout(() => {
					state.wheeling = false;
					moveTo(Math.round(limit(settings, state.p)));
				}, 120);
			};

			const onKeyDown = (event: KeyboardEvent) => {
				if (
					event.target instanceof Element &&
					event.target.closest('input, textarea, select, [contenteditable="true"]')
				)
					return;
				const keys: Record<string, () => void> = {
					ArrowRight: () => step(1),
					ArrowLeft: () => step(-1),
					Home: () => goTo(0),
					End: () => goTo(settings.count - 1)
				};
				if (!keys[event.key]) return;
				event.preventDefault();
				keys[event.key]();
			};

			const onEnter = () => {
				state.hovered = true;
			};

			const onLeave = () => {
				state.hovered = false;
				wake();
			};

			const onFocusIn = () => {
				try {
					state.focused =
						root.matches(':focus-visible') || Boolean(root.querySelector(':focus-visible'));
				} catch {
					state.focused = false;
				}
			};

			const onFocusOut = (event: FocusEvent) => {
				if (event.relatedTarget instanceof Node && root.contains(event.relatedTarget)) return;
				state.focused = false;
				wake();
			};

			const onVisibility = () => {
				if (document.hidden) return;
				state.last = 0;
				wake();
			};

			const resizeObserver = new ResizeObserver((entries) => {
				const box = entries[entries.length - 1]?.contentRect;
				if (box) width = Math.max(1, Math.round(box.width));
			});
			resizeObserver.observe(stage);
			const visibility = new IntersectionObserver((entries) => {
				state.visible = entries.some((entry) => entry.isIntersecting);
				if (state.visible) wake();
			});
			visibility.observe(root);

			viewport.addEventListener('pointerdown', onPointerDown);
			viewport.addEventListener('pointermove', onPointerMove);
			viewport.addEventListener('pointerup', onPointerUp);
			viewport.addEventListener('pointercancel', onPointerUp);
			viewport.addEventListener('click', onClickCapture, true);
			viewport.addEventListener('wheel', onWheel, { passive: false });
			root.addEventListener('keydown', onKeyDown);
			root.addEventListener('mouseenter', onEnter);
			root.addEventListener('mouseleave', onLeave);
			root.addEventListener('focusin', onFocusIn);
			root.addEventListener('focusout', onFocusOut);
			document.addEventListener('visibilitychange', onVisibility);

			engine = {
				goTo,
				step,
				wake,
				sync: () => {
					const s = settings;
					if (!s.loop && s.count) {
						state.target = clamp(Math.round(state.target), 0, s.count - 1);
						state.p = clamp(state.p, -0.3, s.count - 0.7);
					}
					announce();
					apply();
					wake();
				}
			};
			engine.sync();

			return () => {
				alive = false;
				cancelAnimationFrame(raf);
				window.clearTimeout(state.wheelTimer);
				engine = null;
				resizeObserver.disconnect();
				visibility.disconnect();
				viewport.removeEventListener('pointerdown', onPointerDown);
				viewport.removeEventListener('pointermove', onPointerMove);
				viewport.removeEventListener('pointerup', onPointerUp);
				viewport.removeEventListener('pointercancel', onPointerUp);
				viewport.removeEventListener('click', onClickCapture, true);
				viewport.removeEventListener('wheel', onWheel);
				root.removeEventListener('keydown', onKeyDown);
				root.removeEventListener('mouseenter', onEnter);
				root.removeEventListener('mouseleave', onLeave);
				root.removeEventListener('focusin', onFocusIn);
				root.removeEventListener('focusout', onFocusOut);
				document.removeEventListener('visibilitychange', onVisibility);
			};
		})
	);

	/**
	 * Upstream's no-deps layout effect. The inline poses are only re-rendered when `settings`
	 * change (they read `active` untracked), and `sync` reads `settings`, so it re-applies the live
	 * poses right after every such render.
	 */
	$effect(() => {
		engine?.sync();
	});

	$effect(() => {
		const current = active;
		if (reported === current) return;
		reported = current;
		untrack(() => onChange?.(current));
	});

	$effect(() => {
		const current = active;
		const last = previous;
		previous = current;
		if (!counter?.animate || last === current || prefersReducedMotion()) return;
		const delta = untrack(() =>
			loop && count > 1 ? nearest(current - last, count) : current - last
		);
		counter.animate(
			[
				{ transform: `translateY(${delta > 0 ? 70 : -70}%)`, opacity: 0 },
				{ transform: 'translateY(0)', opacity: 1 }
			],
			{ duration: 320, easing: 'cubic-bezier(0.2, 0.8, 0.2, 1)' }
		);
	});

	const controls = $derived(count > 1 && (indicator !== 'none' || arrows || settings.autoplay));
	const atStart = $derived(!settings.loop && active === 0);
	const atEnd = $derived(!settings.loop && active === count - 1);
	const perspective = $derived(
		mode === 'cube' ? `${Math.round(cardWidth * 2.6)}px` : mode === 'tilt' ? '1000px' : undefined
	);
	const mask = $derived(clipped ? edgeMask(inset) : undefined);
	const inside = $derived(frame && !round);
	const rootStyle = $derived(
		[
			...Object.entries(THEMES[theme] ?? THEMES.dark).map(([name, value]) => `${name}: ${value}`),
			`--carousel-radius: ${round ? 9999 : Math.max(0, radius)}px`,
			`--carousel-scale: ${clamp(cardWidth / 300, 0.86, 1)}`,
			`width: ${typeof maxWidth === 'number' ? '100%' : maxWidth}`,
			typeof maxWidth === 'number' ? `max-width: ${maxWidth}px` : '',
			style
		]
			.filter(Boolean)
			.join('; ')
	);
</script>

{#snippet itemCard(
	{ image, alt = '', icon: Mark, title, description }: CarouselItem,
	compact: boolean
)}
	{@const text = Boolean(title || description)}
	<div class={['carousel-card', image && 'has-image', round && 'is-round']}>
		{#if image}
			<img class="carousel-image" src={image} {alt} draggable="false" decoding="async" />
		{/if}
		{#if image && text}
			<span class="carousel-scrim"></span>
		{/if}
		{#if Mark}
			<span class="carousel-icon"><Mark aria-hidden="true" /></span>
		{/if}
		{#if text}
			<div class="carousel-text">
				{#if title}
					<div class="carousel-title">{title}</div>
				{/if}
				{#if description && !compact}
					<p class="carousel-description">{description}</p>
				{/if}
			</div>
		{/if}
		<span class="carousel-card-rim"></span>
	</div>
{/snippet}

{#snippet controlsNode()}
	{#if controls}
		<div class="carousel-controls" style:width="{cardWidth}px">
			{#if arrows}
				<button
					type="button"
					class="carousel-arrow"
					aria-label="Previous slide"
					disabled={atStart}
					onclick={() => engine?.step(-1)}><LeftIcon aria-hidden="true" /></button
				>
			{/if}

			{#if indicator === 'dots'}
				<div class="carousel-dots">
					{#each items as _, index (index)}
						<button
							type="button"
							class={['carousel-dot', index === active && 'is-active']}
							aria-label="Go to slide {index + 1}"
							aria-current={index === active ? 'true' : undefined}
							onclick={() => engine?.goTo(index)}><span class="carousel-dot-mark"></span></button
						>
					{/each}
				</div>
			{:else if indicator === 'bars'}
				<div class="carousel-bars">
					{#each items as _, index (index)}
						<!-- The engine drives the fill; `active` is read untracked so renders never reset it. -->
						{@const shown = untrack(() => active)}
						<button
							type="button"
							class="carousel-bar"
							aria-label="Go to slide {index + 1}"
							aria-current={index === active ? 'true' : undefined}
							onclick={() => engine?.goTo(index)}
							><span class="carousel-bar-track"
								><span
									bind:this={fills[index]}
									class="carousel-bar-fill"
									style:transform="scaleX({index < shown
										? 1
										: index === shown && !settings.autoplay
											? 1
											: 0})"
								></span></span
							></button
						>
					{/each}
				</div>
			{:else if indicator === 'counter'}
				<div class="carousel-counter">
					<span bind:this={counter} class="carousel-counter-current"
						>{String(active + 1).padStart(2, '0')}</span
					>
					<span>/</span>
					<span>{String(count).padStart(2, '0')}</span>
				</div>
			{/if}

			{#if arrows}
				<button
					type="button"
					class="carousel-arrow"
					aria-label="Next slide"
					disabled={atEnd}
					onclick={() => engine?.step(1)}><RightIcon aria-hidden="true" /></button
				>
			{/if}

			{#if settings.autoplay}
				<button
					type="button"
					class="carousel-arrow"
					data-autoplay-toggle
					aria-label={stopped ? 'Play autoplay' : 'Pause autoplay'}
					onclick={() => {
						stopped = !stopped;
						engine?.wake();
					}}
					>{#if stopped}<PlayIcon aria-hidden="true" />{:else}<PauseIcon
							aria-hidden="true"
						/>{/if}</button
				>
			{/if}
		</div>
	{/if}
{/snippet}

<!-- svelte-ignore a11y_no_noninteractive_tabindex (upstream: the region takes the arrow keys) -->
<div
	bind:this={root}
	class={['carousel-container', frame && 'has-frame', round && 'is-round', className]}
	style={rootStyle}
	role="region"
	aria-roledescription="carousel"
	aria-label={label}
	tabindex="0"
>
	<div bind:this={stage} class="carousel-stage">
		<div
			bind:this={viewport}
			class={['carousel-viewport', fitted && 'is-fit']}
			data-draggable={settings.draggable ? 'true' : undefined}
			aria-live={settings.autoplay && !stopped ? 'off' : 'polite'}
			style:height={fitted ? undefined : `${cardHeight}px`}
			style:margin-inline={bleed ? `${-bleed}px` : undefined}
			style:perspective
			style:overflow-x={clipped ? 'clip' : 'visible'}
			style:mask-image={mask}
			style:-webkit-mask-image={mask}
		>
			{#each items as item, index (keyOf(item, index))}
				<!-- The engine drives the pose; `active` is read untracked so renders never reset it. -->
				{@const initial = pose(
					index,
					untrack(() => active),
					settings
				)}
				<!-- svelte-ignore a11y_click_events_have_key_events, a11y_no_noninteractive_element_interactions (upstream: keys are handled by the region) -->
				<div
					bind:this={slides[index]}
					class="carousel-slide"
					style:left="{inset}px"
					style:width="{cardWidth}px"
					style:height={fitted ? undefined : `${cardHeight}px`}
					style:transform={initial.transform}
					style:opacity={initial.opacity}
					style:visibility={initial.visible ? 'visible' : 'hidden'}
					style:z-index={initial.layer}
					style:--carousel-focus={initial.focus}
					data-current={index === active ? 'true' : undefined}
					role="group"
					aria-roledescription="slide"
					aria-label="{index + 1} of {count}"
					onclick={() => {
						if (index !== active) engine?.goTo(index);
					}}
				>
					{#if card}
						<div class={['carousel-card is-custom', round && 'is-round']}>
							{@render card(item, index)}
							<span class="carousel-card-rim"></span>
						</div>
					{:else}
						{@render itemCard(
							typeof item === 'string' ? { image: item } : item,
							round && cardWidth < 240
						)}
					{/if}
					{#if mode === 'cube'}
						<span bind:this={shades[index]} class="carousel-shade" style:opacity={initial.shade}
						></span>
					{/if}
				</div>
			{/each}
		</div>

		{#if inside}
			{@render controlsNode()}
		{/if}
		{#if frame}
			<span class="carousel-frame-rim"></span>
		{/if}
	</div>

	{#if !inside}
		{@render controlsNode()}
	{/if}
</div>

<style>
	.carousel-container {
		position: relative;
		display: flex;
		flex-direction: column;
		align-items: center;
		gap: 20px;
		max-width: 100%;
		box-sizing: border-box;
		outline: none;
		-webkit-tap-highlight-color: transparent;
	}

	.carousel-container.has-frame {
		gap: 16px;
	}

	.carousel-stage {
		position: relative;
		display: flex;
		flex-direction: column;
		align-items: center;
		align-self: stretch;
		gap: 12px;
		box-sizing: border-box;
		border-radius: var(--carousel-radius);
	}

	/* Deviation: upstream rings the stage; the ring sits on the focused root itself, so it is the
	   focused element's own visible indicator (WCAG 2.4.7, the site's keyboard gate). */
	.carousel-container:focus-visible {
		border-radius: var(--carousel-radius);
		outline: 2px solid var(--carousel-ink);
		outline-offset: 4px;
	}

	.carousel-container.has-frame .carousel-stage {
		padding: 10px;
		border-radius: calc(var(--carousel-radius) + 10px);
		background: var(--carousel-frame);
		box-shadow: var(--carousel-frame-shadow);
		overflow: hidden;
		-webkit-backdrop-filter: blur(20px) saturate(1.6);
		backdrop-filter: blur(20px) saturate(1.6);
	}

	.carousel-container.has-frame.is-round .carousel-stage {
		border-radius: 50%;
	}

	.carousel-frame-rim {
		position: absolute;
		inset: 0;
		z-index: 30;
		border-radius: inherit;
		box-shadow:
			inset 0 0 0 1px var(--carousel-frame-edge),
			inset 0 1px 0 var(--carousel-frame-highlight);
		pointer-events: none;
	}

	.carousel-viewport {
		position: relative;
		align-self: stretch;
		touch-action: pan-y;
		user-select: none;
		-webkit-user-select: none;
	}

	/* `fit`: every slide in one grid cell, so the row is as tall as the tallest card's content. */
	.carousel-viewport.is-fit {
		display: grid;
		grid-template-columns: minmax(0, 1fr);
	}

	.carousel-viewport[data-draggable='true'] {
		cursor: grab;
	}

	.carousel-viewport:global([data-dragging='true']) {
		cursor: grabbing;
	}

	.carousel-slide {
		position: absolute;
		top: 0;
		backface-visibility: hidden;
		-webkit-backface-visibility: hidden;
		will-change: transform, opacity;
	}

	.carousel-viewport.is-fit > .carousel-slide {
		position: relative;
		grid-area: 1 / 1;
	}

	.carousel-slide:not([data-current]) {
		cursor: pointer;
	}

	.carousel-card {
		position: relative;
		display: flex;
		flex-direction: column;
		align-items: flex-start;
		justify-content: space-between;
		gap: 16px;
		width: 100%;
		height: 100%;
		padding: calc(20px * var(--carousel-scale, 1));
		box-sizing: border-box;
		border-radius: var(--carousel-radius);
		background: var(--carousel-tile);
		box-shadow: var(--carousel-tile-shadow);
		color: var(--carousel-ink);
		overflow: hidden;
		transition: filter 0.25s ease;
	}

	.carousel-card-rim {
		position: absolute;
		inset: 0;
		border-radius: inherit;
		box-shadow:
			inset 0 0 0 1px var(--carousel-tile-edge),
			inset 0 1px 0 var(--carousel-tile-highlight);
		pointer-events: none;
	}

	.carousel-card.is-custom {
		display: block;
		padding: 0;
	}

	.carousel-card.is-round {
		align-items: center;
		justify-content: center;
		gap: 14px;
		padding: 14%;
		text-align: center;
	}

	.carousel-image {
		position: absolute;
		inset: 0;
		width: 100%;
		height: 100%;
		object-fit: cover;
		pointer-events: none;
	}

	.carousel-scrim {
		position: absolute;
		inset: 0;
		opacity: var(--carousel-focus, 1);
		pointer-events: none;
		background: linear-gradient(
			to top,
			rgba(0, 0, 0, 0.62) 0%,
			rgba(0, 0, 0, 0.6) 8%,
			rgba(0, 0, 0, 0.54) 17%,
			rgba(0, 0, 0, 0.45) 26%,
			rgba(0, 0, 0, 0.34) 36%,
			rgba(0, 0, 0, 0.22) 46%,
			rgba(0, 0, 0, 0.11) 56%,
			rgba(0, 0, 0, 0.04) 64%,
			rgba(0, 0, 0, 0) 72%
		);
	}

	.carousel-card.is-round .carousel-scrim {
		background: rgba(0, 0, 0, 0.3);
	}

	.carousel-icon {
		position: relative;
		display: grid;
		place-items: center;
		flex: none;
		width: 32px;
		height: 32px;
		border-radius: 50%;
		background: var(--carousel-badge);
		color: var(--carousel-ink);
	}

	.carousel-card.has-image .carousel-icon {
		background: rgba(255, 255, 255, 0.18);
		color: #ffffff;
		backdrop-filter: blur(10px);
		-webkit-backdrop-filter: blur(10px);
	}

	.carousel-icon :global(svg) {
		width: 16px;
		height: 16px;
	}

	.carousel-text {
		position: relative;
		margin-top: auto;
		opacity: var(--carousel-focus, 1);
	}

	.carousel-card.is-round .carousel-text {
		margin-top: 0;
	}

	.carousel-title {
		font-size: calc(18px * var(--carousel-scale, 1));
		font-weight: 600;
		line-height: 1.25;
		letter-spacing: -0.01em;
	}

	.carousel-description {
		margin: 4px 0 0;
		font-size: calc(14px * var(--carousel-scale, 1));
		line-height: 1.45;
		color: var(--carousel-muted);
	}

	.carousel-card.has-image .carousel-title {
		color: #ffffff;
	}

	.carousel-card.has-image .carousel-description {
		color: rgba(255, 255, 255, 0.78);
	}

	.carousel-shade {
		position: absolute;
		inset: 0;
		border-radius: var(--carousel-radius);
		background: #000000;
		pointer-events: none;
	}

	.carousel-controls {
		display: flex;
		align-items: center;
		justify-content: center;
		gap: 12px;
		max-width: 100%;
	}

	.carousel-arrow {
		display: grid;
		place-items: center;
		flex: none;
		width: 32px;
		height: 32px;
		padding: 0;
		border: none;
		border-radius: 50%;
		background: var(--carousel-tile);
		box-shadow:
			inset 0 0 0 1px var(--carousel-tile-edge),
			inset 0 1px 0 var(--carousel-tile-highlight),
			var(--carousel-tile-shadow);
		color: var(--carousel-ink);
		cursor: pointer;
		transition:
			opacity 0.2s ease,
			filter 0.2s ease,
			transform 0.2s ease;
	}

	.carousel-arrow :global(svg) {
		width: 16px;
		height: 16px;
	}

	.carousel-arrow:disabled {
		opacity: 0.35;
		cursor: default;
	}

	.carousel-arrow:not(:disabled):active {
		filter: var(--carousel-press);
		transform: scale(0.92);
		transition-duration: 0s;
	}

	.carousel-arrow:focus-visible,
	.carousel-dot:focus-visible,
	.carousel-bar:focus-visible {
		outline: 2px solid var(--carousel-ink);
		outline-offset: 2px;
	}

	.carousel-dots {
		display: flex;
		align-items: center;
	}

	.carousel-dot {
		display: grid;
		place-items: center;
		width: 24px;
		height: 24px;
		padding: 0;
		border: none;
		border-radius: 50%;
		background: none;
		cursor: pointer;
	}

	.carousel-dot-mark {
		width: 8px;
		height: 8px;
		border-radius: 50%;
		background: var(--carousel-faint);
		transition:
			background-color 0.2s ease,
			transform 0.2s ease;
	}

	.carousel-dot.is-active .carousel-dot-mark {
		background: var(--carousel-ink);
		transform: scale(1.2);
	}

	.carousel-bars {
		display: flex;
		flex: 1;
		gap: 6px;
		min-width: 0;
	}

	.carousel-bar {
		display: flex;
		align-items: center;
		flex: 1;
		height: 24px;
		padding: 0;
		border: none;
		background: none;
		cursor: pointer;
	}

	.carousel-bar-track {
		position: relative;
		width: 100%;
		height: 3px;
		border-radius: 3px;
		background: var(--carousel-faint);
		overflow: hidden;
		transition: background-color 0.2s ease;
	}

	.carousel-bar-fill {
		position: absolute;
		inset: 0;
		background: var(--carousel-ink);
		transform-origin: left center;
	}

	.carousel-counter {
		display: flex;
		align-items: baseline;
		gap: 6px;
		overflow: hidden;
		font-size: 13px;
		font-variant-numeric: tabular-nums;
		color: var(--carousel-muted);
	}

	.carousel-counter-current {
		display: inline-block;
		color: var(--carousel-ink);
	}

	@media (hover: hover) {
		.carousel-slide:hover .carousel-card {
			filter: var(--carousel-hover);
		}

		.carousel-arrow:not(:disabled):hover {
			filter: var(--carousel-hover);
		}

		.carousel-arrow:not(:disabled):hover:active {
			filter: var(--carousel-press);
		}

		.carousel-dot:not(.is-active):hover .carousel-dot-mark,
		.carousel-bar:hover .carousel-bar-track {
			background: var(--carousel-soft);
		}
	}
</style>
