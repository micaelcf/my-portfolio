import type { MissingField } from '#lib/content/completeness.ts';

/**
 * Leaf values of a doc by dot path (`title.en`, `metrics.0.value`). Arrays of objects flatten per
 * index; arrays of scalars (`stack`, `skills`) and `null` are single leaves. Key order is
 * irrelevant, so docs read back from jsonb compare equal to the ones the form built.
 */
function flatten(value: unknown, path: string, out: Map<string, string>): Map<string, string> {
	if (Array.isArray(value) && value.some((item) => item !== null && typeof item === 'object')) {
		value.forEach((item, i) => flatten(item, `${path}.${i}`, out));
	} else if (value !== null && typeof value === 'object' && !Array.isArray(value)) {
		for (const [key, child] of Object.entries(value)) {
			flatten(child, path === '' ? key : `${path}.${key}`, out);
		}
	} else {
		out.set(path, JSON.stringify(value));
	}
	return out;
}

/** Field paths whose values differ between two docs, in `a`'s field order. */
export function changedPaths(a: object, b: object): string[] {
	const left = flatten(a, '', new Map());
	const right = flatten(b, '', new Map());
	const changed = [...left].filter(([path, value]) => right.get(path) !== value).map(([p]) => p);
	for (const path of right.keys()) if (!left.has(path)) changed.push(path);
	return changed;
}

/** `title (pt-BR)` for a localized field, `slug` for a shared one. */
export function formatMissing(field: MissingField): string {
	return field.locale === null ? field.path : `${field.path} (${field.locale})`;
}
