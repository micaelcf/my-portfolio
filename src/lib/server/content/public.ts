import { and, asc, desc, eq, inArray, isNotNull, sql, type SQL } from 'drizzle-orm';
import type {
	CertificationDoc,
	DocByKind,
	EducationDoc,
	EntryKind,
	ExperienceDoc,
	Localized,
	MediaRef,
	ProfileDoc,
	ProjectDoc,
	SkillGroupDoc,
	TestimonialDoc
} from '#lib/content/docs.ts';
import { LOCALES } from '#lib/content/docs.ts';
import type {
	BodyImageResolver,
	CaseStudyRef,
	HomeInput,
	MediaResolver,
	ResolvedMedia,
	ResumeInput
} from '#lib/content/view-models.ts';
import { db } from '#lib/server/db/index.ts';
import { entry, mediaAsset, mediaBlob, resumeFile } from '#lib/server/db/schema.ts';

// Public read model: `published` snapshots only, never `draft`, never `media_blob.bytes`.

export type MediaIndex = Record<
	string /* assetId */,
	{
		width: number | null;
		height: number | null;
		blobs: { hash: string; format: string; width: number | null }[];
	}
>;

type Db = typeof db;
type Tx = Parameters<Parameters<Db['transaction']>[0]>[0];

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const BODY_MEDIA = /\/media\/([0-9a-f]+)\.[a-z0-9]+/g;

const startDesc = desc(sql`${entry.published}->'period'->>'start'`);

/** Published docs of `kind`, by `position` (then period start desc for dated kinds). */
export async function publishedOf<K extends EntryKind>(
	kind: K,
	where?: SQL
): Promise<{ id: string; doc: DocByKind[K]; publishedAt: Date | null }[]> {
	const dated = kind === 'experience' || kind === 'education';
	const rows = await db
		.select({ id: entry.id, doc: entry.published, publishedAt: entry.publishedAt })
		.from(entry)
		.where(and(eq(entry.kind, kind), isNotNull(entry.published), where))
		.orderBy(
			...(dated ? [asc(entry.position), startDesc] : [asc(entry.position)]),
			asc(entry.createdAt)
		);
	return rows as { id: string; doc: DocByKind[K]; publishedAt: Date | null }[];
}

/** Every published project as other pages link to it, in display order. Never selects bodies. */
async function publishedCaseStudies(): Promise<CaseStudyRef[]> {
	const rows = await db
		.select({
			slug: entry.slug,
			title: sql<Localized<string>>`${entry.published}->'title'`,
			pitch: sql<Localized<string>>`${entry.published}->'pitch'`,
			experienceId: sql<string | null>`${entry.published}->>'experienceId'`
		})
		.from(entry)
		.where(and(eq(entry.kind, 'project'), isNotNull(entry.published)))
		.orderBy(asc(entry.position), asc(entry.createdAt));
	return rows.flatMap(({ slug, ...ref }) => (slug === null ? [] : [{ slug, ...ref }]));
}

const docs = <T>(rows: { doc: T }[]) => rows.map((r) => r.doc);

export async function publishedProfile(): Promise<ProfileDoc> {
	const [row] = await publishedOf('profile');
	if (!row) throw new Error('No published profile');
	return row.doc;
}

/**
 * Slugs of published projects: all of them, or those linked to `experienceId`.
 * Takes an optional transaction so the content service can read inside its publish tx.
 */
export async function publishedProjectSlugs(
	experienceId?: string,
	conn: Db | Tx = db
): Promise<string[]> {
	const rows = await conn
		.select({ slug: entry.slug })
		.from(entry)
		.where(
			and(
				eq(entry.kind, 'project'),
				isNotNull(entry.published),
				experienceId === undefined
					? undefined
					: sql`${entry.published}->>'experienceId' = ${experienceId}`
			)
		)
		.orderBy(asc(entry.position));
	return rows.flatMap((r) => (r.slug === null ? [] : [r.slug]));
}

function refsOf(
	doc: ProjectDoc | ExperienceDoc | ProfileDoc | TestimonialDoc
): (MediaRef | null)[] {
	if ('gallery' in doc) return [doc.cover, ...doc.gallery];
	if ('companyLogo' in doc) return [doc.companyLogo];
	return [doc.avatar];
}

function bodyHashes(doc: ProjectDoc): string[] {
	return LOCALES.flatMap((locale) => [...doc.body[locale].matchAll(BODY_MEDIA)].map((m) => m[1]));
}

/** Index of every asset referenced by `refs` or by a `/media/<hash>` in `hashes`. Never selects bytes. */
async function mediaIndexFor(
	refs: (MediaRef | null)[],
	hashes: string[] = []
): Promise<MediaIndex> {
	const ids = new Set(refs.flatMap((ref) => (ref && UUID.test(ref.assetId) ? [ref.assetId] : [])));
	if (hashes.length > 0) {
		const byHash = await db
			.select({ assetId: mediaBlob.assetId })
			.from(mediaBlob)
			.where(inArray(mediaBlob.hash, [...new Set(hashes)]));
		for (const row of byHash) ids.add(row.assetId);
	}
	if (ids.size === 0) return {};

	const assetIds = [...ids];
	const [assets, blobs] = await Promise.all([
		db
			.select({ id: mediaAsset.id, width: mediaAsset.width, height: mediaAsset.height })
			.from(mediaAsset)
			.where(inArray(mediaAsset.id, assetIds)),
		db
			.select({
				assetId: mediaBlob.assetId,
				hash: mediaBlob.hash,
				format: mediaBlob.format,
				width: mediaBlob.width
			})
			.from(mediaBlob)
			.where(inArray(mediaBlob.assetId, assetIds))
			.orderBy(asc(mediaBlob.width))
	]);

	const index: MediaIndex = {};
	for (const a of assets) index[a.id] = { width: a.width, height: a.height, blobs: [] };
	for (const b of blobs) {
		index[b.assetId]?.blobs.push({ hash: b.hash, format: b.format, width: b.width });
	}
	return index;
}

export async function getHomeData(): Promise<HomeInput & { mediaIndex: MediaIndex }> {
	const [profile, experiences, featured, skills, testimonials, education, resumeRows, caseStudies] =
		await Promise.all([
			publishedProfile(),
			publishedOf('experience'),
			publishedOf('project', eq(entry.featured, true)),
			publishedOf('skill_group'),
			publishedOf('testimonial'),
			publishedOf('education'),
			db.select({ locale: resumeFile.locale }).from(resumeFile),
			publishedCaseStudies()
		]);
	const present = new Set(resumeRows.map((r) => r.locale));
	return {
		profile,
		experiences: docs(experiences),
		experienceIds: experiences.map((r) => r.id),
		featured: docs(featured),
		skills: docs(skills),
		testimonials: docs(testimonials),
		education: docs(education),
		resumeLocales: LOCALES.filter((locale) => present.has(locale)),
		experienceById: Object.fromEntries(experiences.map((r) => [r.id, r.doc])),
		caseStudies,
		publishedProjectCount: caseStudies.length,
		mediaIndex: await mediaIndexFor([
			...refsOf(profile),
			...experiences.flatMap((r) => refsOf(r.doc)),
			...featured.flatMap((r) => refsOf(r.doc)),
			...testimonials.flatMap((r) => refsOf(r.doc))
		])
	};
}

export async function getProjectBySlug(slug: string): Promise<{
	doc: ProjectDoc;
	experience: ExperienceDoc | null;
	/** When the entry was last published. */
	publishedAt: Date | null;
	/** Every published project, in display order (related case studies). */
	caseStudies: CaseStudyRef[];
	mediaIndex: MediaIndex;
} | null> {
	const [row] = await publishedOf('project', eq(entry.slug, slug));
	if (!row) return null;
	const doc = row.doc;
	const experienceId = doc.experienceId;
	const [[linked], caseStudies] = await Promise.all([
		experienceId !== null && UUID.test(experienceId)
			? publishedOf('experience', eq(entry.id, experienceId))
			: [],
		publishedCaseStudies()
	]);
	const experience = linked?.doc ?? null;
	return {
		doc,
		experience,
		publishedAt: row.publishedAt,
		caseStudies,
		mediaIndex: await mediaIndexFor(
			[...refsOf(doc), ...(experience ? refsOf(experience) : [])],
			bodyHashes(doc)
		)
	};
}

export async function listProjects(): Promise<{
	docs: ProjectDoc[];
	mediaIndex: MediaIndex;
	/** Published experiences by entry id, so project cards can show the company. */
	experienceById: Record<string, ExperienceDoc>;
}> {
	const [projects, experiences] = await Promise.all([
		publishedOf('project'),
		publishedOf('experience')
	]);
	return {
		docs: docs(projects),
		mediaIndex: await mediaIndexFor(projects.flatMap((r) => refsOf(r.doc))),
		experienceById: Object.fromEntries(experiences.map((r) => [r.id, r.doc]))
	};
}

export async function getResumeData(): Promise<ResumeInput & { mediaIndex: MediaIndex }> {
	const [profile, experiences, education, certifications, skills, resumeRows, caseStudies] =
		await Promise.all([
			publishedProfile(),
			publishedOf('experience'),
			publishedOf('education'),
			publishedOf('certification'),
			publishedOf('skill_group'),
			db.select({ locale: resumeFile.locale }).from(resumeFile),
			publishedCaseStudies()
		]);
	const present = new Set(resumeRows.map((r) => r.locale));
	return {
		profile,
		experiences: docs<ExperienceDoc>(experiences),
		experienceIds: experiences.map((r) => r.id),
		caseStudies,
		education: docs<EducationDoc>(education),
		certifications: docs<CertificationDoc>(certifications),
		skills: docs<SkillGroupDoc>(skills),
		resumeLocales: LOCALES.filter((locale) => present.has(locale)),
		mediaIndex: await mediaIndexFor([
			...refsOf(profile),
			...experiences.flatMap((r) => refsOf(r.doc))
		])
	};
}

/**
 * `/media/<hash>.png` of the published entry's OG card per locale (regenerated on publish), or
 * null when the entry is unpublished or has no complete pair of cards. Never selects bytes.
 */
export async function ogImages(
	target: { kind: 'profile' } | { kind: 'project'; slug: string }
): Promise<Localized<string> | null> {
	const [row] = await db
		.select({ og: entry.ogAssets })
		.from(entry)
		.where(
			and(
				eq(entry.kind, target.kind),
				isNotNull(entry.published),
				target.kind === 'project' ? eq(entry.slug, target.slug) : undefined
			)
		)
		.limit(1);
	const og = row?.og;
	if (!og) return null;
	const blobs = await db
		.select({ assetId: mediaBlob.assetId, hash: mediaBlob.hash })
		.from(mediaBlob)
		.where(and(inArray(mediaBlob.assetId, [og.en, og['pt-BR']]), eq(mediaBlob.format, 'png')));
	const path = (assetId: string) => {
		const blob = blobs.find((b) => b.assetId === assetId);
		return blob && `/media/${blob.hash}.png`;
	};
	const en = path(og.en);
	const pt = path(og['pt-BR']);
	return en && pt ? { en, 'pt-BR': pt } : null;
}

type IndexedAsset = MediaIndex[string];

function srcset(asset: IndexedAsset, format: 'avif' | 'webp'): string {
	return asset.blobs
		.filter((b) => b.format === format && b.width !== null)
		.map((b) => `/media/${b.hash}.${format} ${b.width}w`)
		.join(', ');
}

/** `srcset`s per format, 1280 px WebP fallback (the widest WebP ≤ 1280, else the narrowest). */
function resolveAsset(asset: IndexedAsset | undefined): ResolvedMedia | null {
	if (!asset || asset.width === null || asset.height === null) return null;
	const webps = asset.blobs.filter((b) => b.format === 'webp');
	if (webps.length === 0) return null;
	const fallback = webps.findLast((b) => (b.width ?? 0) <= 1280) ?? webps[0];
	return {
		srcset: { avif: srcset(asset, 'avif'), webp: srcset(asset, 'webp') },
		fallback: `/media/${fallback.hash}.webp`,
		width: asset.width,
		height: asset.height
	};
}

export function resolverFromIndex(index: MediaIndex): MediaResolver {
	return (ref) => resolveAsset(index[ref.assetId]);
}

/** Resolves `/media/<hash>` images of a Markdown body through the same index. */
export function bodyImagesFromIndex(index: MediaIndex): BodyImageResolver {
	const byHash = new Map<string, IndexedAsset>();
	for (const asset of Object.values(index)) {
		for (const blob of asset.blobs) byHash.set(blob.hash, asset);
	}
	return (hash) => resolveAsset(byHash.get(hash));
}
