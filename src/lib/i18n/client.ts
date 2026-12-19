// The one place the browser switches the rendered locale (wuchale's `loadLocale` commits catalogs
// app-wide). Loads must not commit: hover preloads run them for pages that may never open. So
// hydration commits once and later switches commit when a navigation actually happens.
//
// Switches run one after another and each is judged against what was last committed, not against
// the page being left: a navigation superseded before it rendered still committed its locale, and
// the navigation that wins must switch back.

import { loadLocale } from 'wuchale/load-utils';
import '../../locales/main.loader.svelte.js';
import type { Locale } from './locale.ts';

let committed: Locale | null = null;
let queue: Promise<void> = Promise.resolve();

/** Renders the app in `locale`: fetches its catalogs and commits them, unless they already are. */
export function switchLocale(locale: Locale): Promise<void> {
	const run = queue.then(async () => {
		if (locale === committed) return;
		await loadLocale(locale);
		committed = locale;
	});
	queue = run.catch(() => {});
	return run;
}
