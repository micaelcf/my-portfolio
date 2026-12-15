/**
 * Loads `content/` (the real portfolio) into the database through the content service, so every
 * entry passes the same publish gate as the backoffice. Media files are ingested once each.
 * Each entry commits on its own (the service runs its own transactions and OG generation), so a
 * failure part-way deletes every entry and media asset this run created before rethrowing: the
 * database is left as it was found and the import can simply run again.
 * Call after `registerKitShims()` and with `DATABASE_URL` pointing at the target.
 */
import { readdirSync, readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { inArray } from 'drizzle-orm';
import type { DocByKind, EntryKind, MediaRef } from '#lib/content/docs.ts';
import { entry, mediaAsset } from '#lib/server/db/schema.ts';
import type { ContentMedia } from '../content/types.ts';

const contentDir = fileURLToPath(new URL('../content/', import.meta.url));
const projectsDir = `${contentDir}projects/`;

export async function applyContent(): Promise<void> {
	// Dynamic: app modules must load after the shims and with DATABASE_URL set.
	const service = await import('#lib/server/content/service.ts');
	const { ingestImage } = await import('#lib/server/media/ingest.ts');
	const { db } = await import('#lib/server/db/index.ts');
	const { default: profile } = await import('../content/profile.ts');
	const { default: experiences } = await import('../content/experience.ts');
	const { default: education } = await import('../content/education.ts');
	const { default: certifications } = await import('../content/certifications.ts');
	const { default: skills } = await import('../content/skills.ts');
	const { default: testimonials } = await import('../content/testimonials.ts');
	const { default: projects } = await import('../content/projects/index.ts');

	const listed = new Set(projects.map((project) => `${project.slug}.ts`));
	const unlisted = readdirSync(projectsDir).filter(
		(name) => name.endsWith('.ts') && name !== 'index.ts' && !listed.has(name)
	);
	if (unlisted.length > 0) {
		throw new Error(`content/projects/index.ts does not list: ${unlisted.join(', ')}`);
	}

	// Ingesting bytes the library already holds resolves to that existing asset: never ours to delete.
	const preexisting = new Set(
		(await db.select({ id: mediaAsset.id }).from(mediaAsset)).map(({ id }) => id)
	);
	const entryIds: string[] = [];
	const assets = new Map<string, Promise<string>>();

	async function media(ref: ContentMedia): Promise<MediaRef> {
		let assetId = assets.get(ref.file);
		if (assetId === undefined) {
			const bytes = readFileSync(`${contentDir}media/${ref.file}`);
			assetId = ingestImage(bytes, ref.file).then((result) => result.assetId);
			assets.set(ref.file, assetId);
		}
		return { assetId: await assetId, alt: ref.alt };
	}
	const optionalMedia = (ref: ContentMedia | null) => (ref === null ? null : media(ref));

	async function add<K extends EntryKind>(kind: K, doc: DocByKind[K]): Promise<string> {
		const id = await service.createEntry(kind);
		entryIds.push(id);
		await service.saveDraft(id, kind, doc);
		const result = await service.publish(id);
		if (!result.ok)
			throw new Error(`${kind} refused by the publish gate: ${JSON.stringify(result)}`);
		return id;
	}

	async function load(): Promise<void> {
		await add('profile', { ...profile, avatar: await media(profile.avatar) });

		const experienceIds = new Map<string, string>();
		for (const { key, companyLogo, ...doc } of experiences) {
			experienceIds.set(
				key,
				await add('experience', { ...doc, companyLogo: await optionalMedia(companyLogo) })
			);
		}

		for (const { experience, featured, cover, gallery, ...doc } of projects) {
			const { slug } = doc;
			let experienceId: string | null = null;
			if (experience !== null) {
				experienceId = experienceIds.get(experience) ?? null;
				if (experienceId === null) throw new Error(`${slug}: unknown experience "${experience}"`);
			}
			const id = await add('project', {
				...doc,
				experienceId,
				cover: await optionalMedia(cover),
				gallery: await Promise.all(gallery.map(media)),
				body: {
					en: readFileSync(`${projectsDir}${slug}.en.md`, 'utf8'),
					'pt-BR': readFileSync(`${projectsDir}${slug}.pt-BR.md`, 'utf8')
				}
			});
			if (featured) await service.setFeatured(id, true);
		}

		for (const doc of education) await add('education', doc);
		for (const doc of certifications) await add('certification', doc);
		for (const doc of skills) await add('skill_group', doc);
		for (const { avatar, ...doc } of testimonials) {
			await add('testimonial', { ...doc, avatar: await optionalMedia(avatar) });
		}
	}

	/** Deletes this run's entries, their OG images and the images it ingested, in one transaction. */
	async function rollback(): Promise<void> {
		const ingested = (await Promise.allSettled(assets.values())).flatMap((result) =>
			result.status === 'fulfilled' ? [result.value] : []
		);
		await db.transaction(async (tx) => {
			const deleted =
				entryIds.length > 0
					? await tx
							.delete(entry)
							.where(inArray(entry.id, entryIds))
							.returning({ ogAssets: entry.ogAssets })
					: [];
			const og = deleted.flatMap(({ ogAssets }) => (ogAssets ? Object.values(ogAssets) : []));
			const created = [...ingested, ...og].filter((id) => !preexisting.has(id));
			if (created.length > 0) await tx.delete(mediaAsset).where(inArray(mediaAsset.id, created));
		});
	}

	try {
		await load();
	} catch (error) {
		try {
			await rollback();
		} catch (rollbackError) {
			throw new AggregateError(
				[error, rollbackError],
				'Content import failed and so did its rollback: clean the database by hand',
				{ cause: rollbackError }
			);
		}
		throw error;
	}
}
