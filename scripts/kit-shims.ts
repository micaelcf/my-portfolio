/**
 * Lets the app's server modules run under plain Node (seed and content import): serves
 * `$app/env/private` from `process.env`, `$app/server` `read()` from the file system, and Vite
 * `?url` asset imports as absolute file paths. `og: false` replaces OG generation with a no-op.
 * Call before any dynamic import of app modules.
 */
import { registerHooks } from 'node:module';
import { fileURLToPath } from 'node:url';
import { variables } from '../src/env.ts';

const dataModule = (source: string) => `data:text/javascript,${encodeURIComponent(source)}`;

export function registerKitShims({ og }: { og: boolean }): void {
	const envModule = Object.keys(variables)
		.map((name) => `export const ${name} = process.env.${name};`)
		.join('\n');
	const serverModule = `import { readFileSync } from 'node:fs';
export function read(path) { return new Response(readFileSync(path)); }`;
	const shims: Record<string, string> = {
		'$app/env/private': envModule,
		'$app/server': serverModule
	};
	// Without OG generation there are no OG images to discard either.
	if (!og)
		shims['#lib/server/og/generate.ts'] = [
			'export async function generateOg() { return null; }',
			'export async function discardOg() {}',
			'export async function discardUnrecordedOg() {}'
		].join('\n');

	registerHooks({
		resolve(specifier, context, nextResolve) {
			const source = shims[specifier];
			if (source !== undefined) return { url: dataModule(source), shortCircuit: true };
			if (specifier.endsWith('?url') && context.parentURL) {
				const file = fileURLToPath(new URL(specifier.slice(0, -'?url'.length), context.parentURL));
				return {
					url: dataModule(`export default ${JSON.stringify(file)};`),
					shortCircuit: true
				};
			}
			return nextResolve(specifier, context);
		}
	});
}
