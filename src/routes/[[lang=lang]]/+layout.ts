import { browser } from '$app/env';
import { loadLocale } from 'wuchale/load-utils';
import '../../locales/main.loader.svelte.js';
import type { LayoutLoad } from './$types';

/** The page has hydrated: its locale is committed, and switches go through the layout's onNavigate. */
let hydrated = false;

export const load: LayoutLoad = async ({ data }) => {
	// Links preload on hover, which runs this load for a page the visitor may never open: it only
	// fetches the catalogs. Committing (re-rendering the app in `data.locale`) happens once here for
	// hydration, and afterwards only when a navigation actually happens (+layout.svelte).
	if (browser) {
		await loadLocale(data.locale, !hydrated);
		hydrated = true;
	}
	return data;
};
