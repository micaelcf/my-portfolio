import { browser } from '$app/env';
import { loadLocale } from 'wuchale/load-utils';
import '../../locales/main.loader.svelte.js';
import type { LayoutLoad } from './$types';

export const load: LayoutLoad = async ({ data }) => {
	if (browser) await loadLocale(data.locale);
	return data;
};
