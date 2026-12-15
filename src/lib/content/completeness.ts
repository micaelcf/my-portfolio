import {
	LOCALES,
	type DocByKind,
	type EntryKind,
	type Locale,
	type Localized,
	type MediaRef,
	type Period
} from '#lib/content/docs.ts';

export type MissingField = { path: string; locale: Locale | null }; // locale null = non-localized field
export type Completeness = { ok: boolean; missing: MissingField[] };

type Check<T> = (c: Collector, doc: T) => void;

class Collector {
	readonly missing: MissingField[] = [];

	/** Required string: non-blank. */
	text(path: string, value: string) {
		if (value.trim() === '') this.missing.push({ path, locale: null });
	}

	/** Required `Localized`: complete only when both locales are non-blank. */
	localized(path: string, value: Localized<string>) {
		for (const locale of LOCALES) {
			if (value[locale].trim() === '') this.missing.push({ path, locale });
		}
	}

	/** Optional `Localized`: `null` or complete. */
	optionalLocalized(path: string, value: Localized<string> | null) {
		if (value !== null) this.localized(path, value);
	}

	/** Required URL: must parse and use `https:`. */
	url(path: string, value: string) {
		if (!isHttps(value)) this.missing.push({ path, locale: null });
	}

	optionalUrl(path: string, value: string | null) {
		if (value !== null) this.url(path, value);
	}

	/** Every `MediaRef` needs an asset and its alt text in both locales. */
	media(path: string, value: MediaRef | null) {
		if (value === null) return;
		this.text(`${path}.assetId`, value.assetId);
		this.localized(`${path}.alt`, value.alt);
	}

	period(path: string, value: Period) {
		this.text(`${path}.start`, value.start);
		if (value.end !== null) this.text(`${path}.end`, value.end);
	}

	texts(path: string, values: string[]) {
		values.forEach((value, i) => this.text(`${path}.${i}`, value));
	}
}

function isHttps(value: string): boolean {
	try {
		return new URL(value).protocol === 'https:';
	} catch {
		return false;
	}
}

const checks: { [K in EntryKind]: Check<DocByKind[K]> } = {
	project: (c, d) => {
		c.text('slug', d.slug);
		c.localized('title', d.title);
		c.localized('pitch', d.pitch);
		c.localized('role', d.role);
		c.period('period', d.period);
		c.texts('stack', d.stack);
		d.metrics.forEach((m, i) => {
			c.localized(`metrics.${i}.label`, m.label);
			c.text(`metrics.${i}.value`, m.value);
		});
		c.optionalUrl('links.live', d.links.live);
		c.optionalUrl('links.repo', d.links.repo);
		c.optionalLocalized('anonymizedCompany', d.anonymizedCompany);
		c.media('cover', d.cover);
		d.gallery.forEach((ref, i) => c.media(`gallery.${i}`, ref));
		c.localized('body', d.body);
	},
	experience: (c, d) => {
		c.text('company', d.company);
		c.media('companyLogo', d.companyLogo);
		c.localized('title', d.title);
		c.period('period', d.period);
		c.localized('location', d.location);
		c.localized('summary', d.summary);
		d.highlights.forEach((h, i) => c.localized(`highlights.${i}`, h));
		c.texts('stack', d.stack);
	},
	education: (c, d) => {
		c.text('institution', d.institution);
		c.localized('degree', d.degree);
		c.localized('field', d.field);
		c.period('period', d.period);
		c.optionalLocalized('description', d.description);
	},
	certification: (c, d) => {
		c.text('issuer', d.issuer);
		c.localized('name', d.name);
		c.text('issuedAt', d.issuedAt);
		if (d.expiresAt !== null) c.text('expiresAt', d.expiresAt);
		c.optionalUrl('credentialUrl', d.credentialUrl);
	},
	skill_group: (c, d) => {
		c.localized('name', d.name);
		c.texts('skills', d.skills);
	},
	testimonial: (c, d) => {
		c.text('author', d.author);
		c.localized('authorTitle', d.authorTitle);
		c.optionalUrl('authorUrl', d.authorUrl);
		c.localized('relation', d.relation);
		c.localized('quote', d.quote);
		c.media('avatar', d.avatar);
		c.text('givenAt', d.givenAt);
	},
	profile: (c, d) => {
		c.text('name', d.name);
		c.localized('headline', d.headline);
		c.localized('bio', d.bio);
		c.localized('location', d.location);
		c.optionalLocalized('availability', d.availability);
		c.media('avatar', d.avatar);
		c.text('timezone', d.timezone);
		c.text('email', d.email);
		c.url('linkedinUrl', d.linkedinUrl);
		c.url('githubUrl', d.githubUrl);
	}
};

/**
 * Shared by the editor badges and the publish gate. Required strings are non-blank; a `Localized`
 * value is complete only when both locales are non-blank; an optional `Localized` is `null` or
 * complete; every `MediaRef.alt` is required in both locales; URLs must be `https:`.
 */
export function completeness<K extends EntryKind>(kind: K, doc: DocByKind[K]): Completeness {
	const c = new Collector();
	(checks[kind] as Check<DocByKind[K]>)(c, doc);
	return { ok: c.missing.length === 0, missing: c.missing };
}
