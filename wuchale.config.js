// @ts-check
import { adapter as svelte, defaultArgs } from '@wuchale/svelte';
import { defineConfig } from 'wuchale';

// @wuchale/svelte 0.21 only treats `.svelte.js` as a module (fresh runtime per function call);
// a `.svelte.ts` file is handled like a component script and gets no runtime inside functions
// (`_w_runtime_ is not defined`). Make `.svelte.ts` behave exactly like `.svelte.js`.
/** @param {string} file */
const asJs = (file) => file.replace(/\.svelte\.ts$/, '.svelte.js');
const { runtime } = defaultArgs;

export default defineConfig({
	locales: ['en', 'pt-BR'],
	// Builds must never call an LLM (wuchale#485 makes builds write catalogs).
	ai: null,
	adapters: {
		main: svelte({
			loader: 'sveltekit',
			runtime: {
				...runtime,
				initReactive: (path, file, ctx) => runtime.initReactive(path, asJs(file), ctx),
				useReactive: (path, file, ctx) =>
					typeof runtime.useReactive === 'function'
						? runtime.useReactive(path, asJs(file), ctx)
						: runtime.useReactive
			},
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
