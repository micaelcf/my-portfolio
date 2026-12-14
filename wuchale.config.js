// @ts-check
import { adapter as svelte } from '@wuchale/svelte';
import { defineConfig } from 'wuchale';

export default defineConfig({
	locales: ['en', 'pt-BR'],
	// Builds must never call an LLM (wuchale#485 makes builds write catalogs).
	ai: null,
	adapters: {
		main: svelte({
			loader: 'sveltekit',
			files: {
				include: ['src/**/*.svelte', 'src/**/*.svelte.{js,ts}'],
				// The backoffice is EN-only and stays out of the catalogs.
				ignore: [
					'src/routes/admin/**',
					'src/lib/components/admin/**',
					'src/lib/admin/**',
					'src/**/*.spec.ts',
					'src/**/*.svelte.spec.ts',
					'src/**/__smoke__/**'
				]
			}
		})
	}
});
