import {
	LOCALES,
	type DocByKind,
	type EntryKind,
	type Locale,
	type Localized,
	type MediaRef,
	type MetaFields,
	type Period
} from '#lib/content/docs.ts';

export type MissingField = { path: string; locale: Locale | null }; // locale null = non-localized field
export type Completeness = { ok: boolean; missing: MissingField[] };

type Check<T> = (c: Collector, doc: T) => void;

// Dot-atom addr-spec (RFC 5322) restricted to the characters a `mailto:` URI carries verbatim
// (RFC 6068 `qchar`), and a domain of LDH labels with at least one dot.
const ATOM = "[A-Za-z0-9!$'*+_~-]+";
const LABEL = '[A-Za-z0-9](?:[A-Za-z0-9-]{0,61}[A-Za-z0-9])?';
const EMAIL = new RegExp(`^${ATOM}(?:\\.${ATOM})*@${LABEL}(?:\\.${LABEL})+$`);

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

	/** Required email: an address the public `mailto:` links can carry as is. */
	email(path: string, value: string) {
		if (!EMAIL.test(value)) this.missing.push({ path, locale: null });
	}

	/** Required IANA time zone, as `Intl.DateTimeFormat` (the public local time) accepts it. */
	timeZone(path: string, value: string) {
		try {
			new Intl.DateTimeFormat('en', { timeZone: value });
		} catch {
			this.missing.push({ path, locale: null });
		}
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
		this.order(`${path}.end`, value);
	}

	/** The end month (reported at `path`) must not come before the start month. */
	order(path: string, value: Period) {
		if (endsBeforeStart(value)) this.missing.push({ path, locale: null });
	}

	/**
	 * Required items of a list rendered as chips: each non-blank and none repeated (trimmed,
	 * case-insensitive, as the tags field dedupes on input); a repeat is reported at its index.
	 */
	texts(path: string, values: string[]) {
		const seen = new Set<string>();
		values.forEach((value, i) => {
			const key = value.trim().toLowerCase();
			if (key === '' || seen.has(key)) this.missing.push({ path: `${path}.${i}`, locale: null });
			seen.add(key);
		});
	}
}

/** Search result limits: longer titles get cut; descriptions outside this range get rewritten. */
export const META_TITLE_MAX = 60;
export const META_DESCRIPTION_RANGE = [120, 160] as const;

export type MetaWarning = {
	path: 'metaTitle' | 'metaDescription';
	locale: Locale;
	length: number;
};

/**
 * Advisory only, never a publish blocker: a filled meta title over 60 characters, or a filled
 * meta description outside 120-160. Blank values fall back to the page's own copy and pass.
 */
export function metaWarnings(doc: MetaFields): MetaWarning[] {
	const warnings: MetaWarning[] = [];
	const [min, max] = META_DESCRIPTION_RANGE;
	for (const locale of LOCALES) {
		const title = doc.metaTitle?.[locale].trim() ?? '';
		if (title.length > META_TITLE_MAX)
			warnings.push({ path: 'metaTitle', locale, length: title.length });
		const description = doc.metaDescription?.[locale].trim() ?? '';
		if (description !== '' && (description.length < min || description.length > max))
			warnings.push({ path: 'metaDescription', locale, length: description.length });
	}
	return warnings;
}

/**
 * Both months are filled and `end` is earlier than `start`. Shared by the publish gate and the
 * period field's inline error. `YYYY-MM` strings order like the months they name.
 */
export function endsBeforeStart({ start, end }: Period): boolean {
	return start !== '' && end !== null && end !== '' && end < start;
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
		c.order('expiresAt', { start: d.issuedAt, end: d.expiresAt });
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
		c.timeZone('timezone', d.timezone);
		c.email('email', d.email);
		c.url('linkedinUrl', d.linkedinUrl);
		c.url('githubUrl', d.githubUrl);
	}
};

/**
 * Shared by the editor badges and the publish gate. Required strings are non-blank; a `Localized`
 * value is complete only when both locales are non-blank; an optional `Localized` is `null` or
 * complete; every `MediaRef.alt` is required in both locales; URLs must be `https:`; the email
 * must fit a `mailto:` link and the time zone must be a valid IANA zone; an end month (period
 * end, certification expiry) must not precede its start month.
 */
export function completeness<K extends EntryKind>(kind: K, doc: DocByKind[K]): Completeness {
	const c = new Collector();
	(checks[kind] as Check<DocByKind[K]>)(c, doc);
	return { ok: c.missing.length === 0, missing: c.missing };
}
