// Asserts properties of the production build output. Usage: node scripts/verify-build.ts <mode>
// Modes: runtime | isr | media-isr | js-budget   (run after `bun run build`)
//        html-guard                               (source gate, no build needed)
import { existsSync, readdirSync, readFileSync, statSync } from 'node:fs';
import { join, sep } from 'node:path';
import { gzipSync } from 'node:zlib';

const FUNCTIONS = '.vercel/output/functions';
const CLIENT = '.svelte-kit/output/client';
const JS_BUDGET_BYTES = 200 * 1024;
// The only component allowed to render raw HTML: it renders sanitized `renderMarkdown` output.
// oxlint's svelte jsPlugin does not enforce `svelte/no-at-html-tags` on templates, so this gate does.
const RAW_HTML_ALLOWED = join('src', 'lib', 'components', 'Prose.svelte');
const FIRST_LOAD_SOURCES = [
	'src/routes/+layout.svelte',
	'src/routes/[[lang=lang]]/+layout.svelte',
	'src/routes/[[lang=lang]]/+layout.ts',
	'src/routes/[[lang=lang]]/+page.svelte'
];

type PrerenderConfig = { expiration: number | false; bypassToken?: string };
type ManifestChunk = { file: string; isEntry?: boolean; imports?: string[] };

function walk(dir: string, out: string[] = []): string[] {
	for (const name of readdirSync(dir)) {
		const path = join(dir, name);
		if (statSync(path).isDirectory()) walk(path, out);
		else out.push(path);
	}
	return out;
}

function fail(message: string): never {
	console.error(`✖ ${message}`);
	process.exit(1);
}

function readJson<T>(path: string): T {
	if (!existsSync(path)) fail(`missing ${path}`);
	return JSON.parse(readFileSync(path, 'utf8')) as T;
}

const checks: Record<string, () => string> = {
	runtime() {
		const configs = walk(FUNCTIONS).filter((p) => p.endsWith(`${sep}.vc-config.json`));
		if (configs.length === 0) fail('no functions in build output');
		for (const path of configs) {
			const { runtime } = readJson<{ runtime: string }>(path);
			if (runtime !== 'nodejs24.x') fail(`${path}: runtime ${runtime}, expected nodejs24.x`);
		}
		return `${configs.length} functions on nodejs24.x`;
	},
	isr() {
		for (const route of ['[[lang=lang]]', join('[[lang=lang]]', '__data.json')]) {
			const config = readJson<PrerenderConfig>(join(FUNCTIONS, `${route}.prerender-config.json`));
			if (config.expiration !== false) fail(`${route}: expiration ${config.expiration}`);
			if ((config.bypassToken ?? '').length < 32)
				fail(`${route}: bypassToken missing or < 32 chars`);
		}
		return 'locale page + __data.json are ISR (expiration false, bypass token set)';
	},
	'media-isr'() {
		const path = join(FUNCTIONS, 'media', '[file].prerender-config.json');
		const config = readJson<PrerenderConfig>(path);
		if (config.expiration !== false) fail(`media: expiration ${config.expiration}`);
		return 'media endpoint is ISR with expiration false';
	},
	'html-guard'() {
		const offenders = walk('src').filter(
			(p) =>
				p.endsWith('.svelte') &&
				p !== RAW_HTML_ALLOWED &&
				readFileSync(p, 'utf8').includes('{@html')
		);
		if (offenders.length > 0) fail(`{@html} outside Prose.svelte: ${offenders.join(', ')}`);
		return '{@html} appears only in Prose.svelte';
	},
	'js-budget'() {
		const manifest = readJson<Record<string, ManifestChunk>>(join(CLIENT, '.vite/manifest.json'));
		const seen = new Set<string>();
		const visit = (key: string) => {
			const chunk = manifest[key];
			if (seen.has(key) || !chunk) return;
			seen.add(key);
			for (const dep of chunk.imports ?? []) visit(dep);
		};
		// Every route node is a manifest entry; the first load is the app entry plus the nodes whose
		// generated module re-exports one of FIRST_LOAD_SOURCES (not the admin routes' nodes).
		const found = new Set<string>();
		for (const [key, chunk] of Object.entries(manifest)) {
			if (!chunk.isEntry) continue;
			if (key.endsWith('/app.js')) {
				found.add('app');
				visit(key);
				continue;
			}
			const source = existsSync(key) ? readFileSync(key, 'utf8') : '';
			const sources = FIRST_LOAD_SOURCES.filter((path) => source.includes(`/${path}"`));
			if (sources.length === 0) continue;
			for (const path of sources) found.add(path);
			visit(key);
		}
		const missing = ['app', ...FIRST_LOAD_SOURCES].filter((root) => !found.has(root));
		if (missing.length > 0) fail(`first-load roots not found in the build: ${missing.join(', ')}`);
		let total = 0;
		for (const key of seen) {
			const { file } = manifest[key];
			if (file.endsWith('.js')) total += gzipSync(readFileSync(join(CLIENT, file))).length;
		}
		const kb = (total / 1024).toFixed(1);
		if (total > JS_BUDGET_BYTES) fail(`first-load JS ${kb} KB gzip > ${JS_BUDGET_BYTES / 1024} KB`);
		return `first-load JS ${kb} KB gzip (${seen.size} chunks)`;
	}
};

const mode = process.argv[2] ?? '';
const check = checks[mode];
if (!check) fail(`unknown mode "${mode}"; expected ${Object.keys(checks).join(' | ')}`);
console.log(`✔ ${check()}`);
