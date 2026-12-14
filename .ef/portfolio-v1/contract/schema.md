# Schema (producer: S-schema)

Written into `src/lib/server/db/schema.ts` verbatim (modulo formatting). Drizzle 0.45.4 has no pg `bytea` builder (`node_modules/drizzle-orm/pg-core` has none; `customType` at `pg-core/columns/custom.d.ts:148`), hence the custom type.

```ts
import { sql } from 'drizzle-orm';
import {
	pgTable,
	pgEnum,
	text,
	integer,
	boolean,
	timestamp,
	jsonb,
	uuid,
	customType,
	index,
	uniqueIndex
} from 'drizzle-orm/pg-core';
import type { DocByKind, EntryKind } from '#lib/content/docs.ts';

const bytea = customType<{ data: Buffer; driverData: Buffer }>({ dataType: () => 'bytea' });

export const entryKind = pgEnum('entry_kind', [
	'project',
	'experience',
	'education',
	'certification',
	'skill_group',
	'profile'
]);
export const mediaKind = pgEnum('media_kind', ['image', 'pdf', 'og']);
export const mediaFormat = pgEnum('media_format', ['avif', 'webp', 'png', 'jpeg', 'pdf']);
export const integrationKind = pgEnum('integration_kind', ['openai', 'resend']);

/** One row per content item. `draft` = working copy, `published` = public snapshot (Q21). */
export const entry = pgTable(
	'entry',
	{
		id: uuid('id').primaryKey().defaultRandom(),
		kind: entryKind('kind').notNull(),
		/** Published slug (projects only); mirrored from published.slug at publish time. */
		slug: text('slug'),
		position: integer('position').notNull().default(0),
		featured: boolean('featured').notNull().default(false),
		draft: jsonb('draft').$type<DocByKind[EntryKind]>().notNull(),
		published: jsonb('published').$type<DocByKind[EntryKind] | null>(),
		/** OG image asset ids per locale, regenerated at publish (projects + profile). */
		ogAssets: jsonb('og_assets').$type<{ en: string; 'pt-BR': string } | null>(),
		draftUpdatedAt: timestamp('draft_updated_at', { withTimezone: true }).notNull().defaultNow(),
		publishedAt: timestamp('published_at', { withTimezone: true }),
		createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow()
	},
	(t) => [
		uniqueIndex('entry_project_slug_uq')
			.on(t.slug)
			.where(sql`${t.kind} = 'project' and ${t.slug} is not null`),
		uniqueIndex('entry_profile_singleton_uq')
			.on(t.kind)
			.where(sql`${t.kind} = 'profile'`),
		index('entry_kind_position_idx').on(t.kind, t.position)
	]
);

export const mediaAsset = pgTable('media_asset', {
	id: uuid('id').primaryKey().defaultRandom(),
	kind: mediaKind('kind').notNull(),
	originalName: text('original_name').notNull(),
	width: integer('width'),
	height: integer('height'),
	createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow()
});

/** Immutable bytes, addressed by sha256 of the bytes. Served at /media/<hash>.<ext>. */
export const mediaBlob = pgTable(
	'media_blob',
	{
		hash: text('hash').primaryKey(),
		assetId: uuid('asset_id')
			.notNull()
			.references(() => mediaAsset.id, { onDelete: 'cascade' }),
		format: mediaFormat('format').notNull(),
		width: integer('width'),
		size: integer('size').notNull(),
		bytes: bytea('bytes').notNull()
	},
	(t) => [index('media_blob_asset_idx').on(t.assetId)]
);

export const resumeFile = pgTable('resume_file', {
	locale: text('locale').primaryKey(), // 'en' | 'pt-BR'
	assetId: uuid('asset_id')
		.notNull()
		.references(() => mediaAsset.id, { onDelete: 'restrict' }),
	uploadedAt: timestamp('uploaded_at', { withTimezone: true }).notNull().defaultNow()
});

export const contactMessage = pgTable(
	'contact_message',
	{
		id: uuid('id').primaryKey().defaultRandom(),
		name: text('name').notNull(),
		email: text('email').notNull(),
		message: text('message').notNull(),
		locale: text('locale').notNull(),
		ipHash: text('ip_hash').notNull(),
		notified: boolean('notified').notNull().default(false),
		readAt: timestamp('read_at', { withTimezone: true }),
		archivedAt: timestamp('archived_at', { withTimezone: true }),
		createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow()
	},
	(t) => [
		index('contact_ip_created_idx').on(t.ipHash, t.createdAt),
		index('contact_created_idx').on(t.createdAt)
	]
);

export const integration = pgTable('integration', {
	kind: integrationKind('kind').primaryKey(),
	/** openai: { baseUrl, model } · resend: { fromAddress, toAddress } */
	config: jsonb('config').$type<Record<string, string>>().notNull(),
	/** `v1.<iv b64url>.<tag b64url>.<ciphertext b64url>` — see contract/auth.md */
	secretCiphertext: text('secret_ciphertext').notNull(),
	secretLast4: text('secret_last4').notNull(),
	updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow()
});

export * from './auth.schema';
```

## Invariants the schema cannot express (enforced in `service.ts`, tested)

- `published` is `null` ⇔ `publishedAt` is `null` ⇔ (for projects) `slug` is `null`.
- `published` always passes `completeness(kind, doc)` with zero missing fields in both locales.
- A published project's `experienceId`, if set, references an `entry` of kind `experience` that is published.
- Every `MediaRef.assetId` inside a published doc references an existing `media_asset`. Media deletion is refused while referenced by any `draft` or `published` doc (scan; fine at portfolio scale).
- Bytes on the wire: postgres.js returns `bytea` hex-encoded (~2× egress per DB read, B) — only `/media` reads bytes, and it is ISR-cached; never `select` `bytes` anywhere else.
