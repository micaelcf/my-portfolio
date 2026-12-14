import { and, eq, inArray, max } from 'drizzle-orm';
import type { Locale } from '#lib/i18n/locale.ts';
import { db } from '#lib/server/db/index.ts';
import { entry, mediaBlob, resumeFile } from '#lib/server/db/schema.ts';

/** Kinds whose content appears in the résumé PDF. Projects are not part of it. */
const RESUME_KINDS = [
	'experience',
	'education',
	'certification',
	'skill_group',
	'profile'
] as const;

/**
 * A locale is stale when its uploaded PDF predates the latest publish of résumé content.
 * A locale without an uploaded PDF has nothing to be stale, so it reports `false`.
 */
export async function resumeStaleness(): Promise<{ en: boolean; 'pt-BR': boolean }> {
	const [[{ latest }], files] = await Promise.all([
		db
			.select({ latest: max(entry.publishedAt) })
			.from(entry)
			.where(inArray(entry.kind, RESUME_KINDS)),
		db.select({ locale: resumeFile.locale, uploadedAt: resumeFile.uploadedAt }).from(resumeFile)
	]);
	const stale = (locale: Locale) => {
		const uploadedAt = files.find((f) => f.locale === locale)?.uploadedAt;
		return latest !== null && uploadedAt !== undefined && uploadedAt < latest;
	};
	return { en: stale('en'), 'pt-BR': stale('pt-BR') };
}

/** Hash of the locale's current résumé PDF, served at `/media/<hash>.pdf`. */
export async function currentResume(locale: Locale): Promise<{ hash: string } | null> {
	const [row] = await db
		.select({ hash: mediaBlob.hash })
		.from(resumeFile)
		.innerJoin(mediaBlob, eq(mediaBlob.assetId, resumeFile.assetId))
		.where(and(eq(resumeFile.locale, locale), eq(mediaBlob.format, 'pdf')))
		.limit(1);
	return row ?? null;
}
