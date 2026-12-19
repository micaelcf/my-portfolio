import { browser } from '$app/env';
import { loadLocale } from 'wuchale/load-utils';
import { switchLocale } from '#lib/i18n/client.ts';
import '../../locales/main.loader.svelte.js';
import type { LayoutLoad } from './$types';

/** The first run is hydration's; every later run may be a hover preload. */
let hydrating = true;

export const load: LayoutLoad = async ({ data }) => {
	// Links preload on hover, which runs this load for a page the visitor may never open: it only
	// fetches the catalogs. Hydration commits its locale here; later switches commit in the
	// layout's onNavigate, when a navigation actually happens. The first run is claimed before
	// awaiting, so a preload starting during hydration's fetch cannot commit too.
	if (browser) {
		const first = hydrating;
		hydrating = false;
		await (first ? switchLocale(data.locale) : loadLocale(data.locale, false));
	}
	return data;
};
