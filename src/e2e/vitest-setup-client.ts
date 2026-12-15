// wuchale rewrites strings in every component; component specs render with the English catalog.
import '../locales/main.loader.svelte.js';
import { loadLocale } from 'wuchale/load-utils';

await loadLocale('en');

// A CI runner has no pointing device: its headless Edge matches neither `(pointer: fine)` nor
// `(hover: hover)`, and no launch flag or CDP media override changes that. Specs run as on a
// desktop with a mouse, so on such a runner the fine/hover queries answer "not coarse", read live
// from the real `(pointer: coarse)` list: CDP touch emulation (`emulateCoarsePointer`) still flips
// them, with change events. A browser that has a pointer is left alone.
const realMatchMedia = window.matchMedia.bind(window);
if (!realMatchMedia('(pointer: fine)').matches && !realMatchMedia('(pointer: coarse)').matches) {
	const DESKTOP = new Set([
		'(pointer: fine)',
		'(hover: hover)',
		'(any-pointer: fine)',
		'(any-hover: hover)'
	]);
	window.matchMedia = (query: string): MediaQueryList => {
		if (!DESKTOP.has(query)) return realMatchMedia(query);
		const coarse = realMatchMedia('(pointer: coarse)');
		return new Proxy(coarse, {
			get(target, property) {
				if (property === 'matches') return !target.matches;
				if (property === 'media') return query;
				const value: unknown = Reflect.get(target, property, target);
				if (typeof value !== 'function') return value;
				const bound: unknown = value.bind(target);
				return bound;
			}
		});
	};
}
