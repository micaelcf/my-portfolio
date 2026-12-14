// Asserts properties of the production build output. Usage: node scripts/verify-build.ts <mode>
// Modes: runtime | isr | media-isr | js-budget   (run after `bun run build`)
import { existsSync, readdirSync, readFileSync, statSync } from 'node:fs';
import { join, sep } from 'node:path';
import { gzipSync } from 'node:zlib';

const FUNCTIONS = '.vercel/output/functions';
const CLIENT = '.svelte-kit/output/client';
const JS_BUDGET_BYTES = 200 * 1024;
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
	'js-budget'() {
		const manifest = readJson<Record<string, ManifestChunk>>(join(CLIENT, '.vite/manifest.json'));
		const seen = new Set<string>();
		const visit = (key: string) => {
			const chunk = manifest[key];
			if (seen.has(key) || !chunk) return;
			seen.add(key);
			for (const dep of chunk.imports ?? []) visit(dep);
		};
		for (const [key, chunk] of Object.entries(manifest)) {
			if (chunk.isEntry || FIRST_LOAD_SOURCES.includes(key)) visit(key);
		}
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
