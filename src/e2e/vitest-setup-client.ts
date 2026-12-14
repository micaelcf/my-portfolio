// wuchale rewrites strings in every component; component specs render with the English catalog.
import '../locales/main.loader.svelte.js';
import { loadLocale } from 'wuchale/load-utils';

await loadLocale('en');
