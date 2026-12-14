import { eq } from 'drizzle-orm';
import satori, { type Font } from 'satori';
import sharp from 'sharp';
import { read } from '$app/server';
import type { Locale, ProfileDoc, ProjectDoc } from '#lib/content/docs.ts';
import { db } from '#lib/server/db/index.ts';
import { entry } from '#lib/server/db/schema.ts';
import { ingestOg } from '#lib/server/media/ingest.ts';
import geistBoldUrl from '../../../../static/og-fonts/Geist-Bold.ttf?url';
import geistRegularUrl from '../../../../static/og-fonts/Geist-Regular.ttf?url';

const WIDTH = 1200;
const HEIGHT = 630;
const MAX_CHIPS = 6;

/** Dark theme tokens (`src/routes/layout.css`). */
const C = {
	bg: '#08090a',
	surface: '#101112',
	surface2: '#17181a',
	fg: '#f7f7f5',
	muted: '#a3a3a3',
	border: '#262626',
	accent: '#bef264',
	accent2: '#34d399'
};

let fonts: Promise<Font[]> | undefined;

/** Static Geist instances; satori reads TTF/OTF/WOFF, not WOFF2 or variable fonts. */
function loadFonts(): Promise<Font[]> {
	fonts ??= Promise.all(
		[geistRegularUrl, geistBoldUrl].map(async (url) => read(url).arrayBuffer())
	).then(
		([regular, bold]): Font[] => [
			{ name: 'Geist', data: regular, weight: 400, style: 'normal' },
			{ name: 'Geist', data: bold, weight: 700, style: 'normal' }
		],
		(e: unknown) => {
			fonts = undefined;
			throw e;
		}
	);
	return fonts;
}

type Card = { title: string; pitch: string; chips: string[] };
type VNode = { type: string; props: { style?: Record<string, unknown>; children?: unknown } };

const el = (type: string, style: Record<string, unknown>, children?: unknown): VNode => ({
	type,
	props: { style, children }
});

/** 1200×630 card: accent mark, title, pitch, stack chips, accent rule along the bottom. */
function cardNode({ title, pitch, chips }: Card): VNode {
	return el(
		'div',
		{
			width: '100%',
			height: '100%',
			// satori sizes boxes as content-box; without this the padding pushes the chips off-canvas
			boxSizing: 'border-box',
			display: 'flex',
			flexDirection: 'column',
			justifyContent: 'space-between',
			padding: '72px 80px 64px',
			background: C.bg,
			backgroundImage: `radial-gradient(circle at 92% 8%, ${C.surface2} 0%, ${C.bg} 55%)`,
			color: C.fg,
			fontFamily: 'Geist'
		},
		[
			el('div', { display: 'flex', flexDirection: 'column' }, [
				el('div', {
					width: 56,
					height: 8,
					borderRadius: 4,
					backgroundImage: `linear-gradient(90deg, ${C.accent}, ${C.accent2})`,
					marginBottom: 40
				}),
				el(
					'div',
					{
						display: 'block',
						fontSize: 68,
						fontWeight: 700,
						lineHeight: 1.08,
						letterSpacing: -2,
						lineClamp: 2
					},
					title
				),
				el(
					'div',
					{
						display: 'block',
						marginTop: 28,
						fontSize: 32,
						lineHeight: 1.35,
						color: C.muted,
						lineClamp: 3
					},
					pitch
				)
			]),
			el(
				'div',
				{ display: 'flex', flexWrap: 'wrap', gap: 12 },
				chips.slice(0, MAX_CHIPS).map((chip) =>
					el(
						'div',
						{
							display: 'flex',
							padding: '8px 18px',
							borderRadius: 999,
							border: `1px solid ${C.border}`,
							background: C.surface,
							color: C.fg,
							fontSize: 24
						},
						chip
					)
				)
			)
		]
	);
}

type OgSource = { kind: 'project'; doc: ProjectDoc } | { kind: 'profile'; doc: ProfileDoc };

async function renderOg(source: OgSource, locale: Locale, fonts: Font[]): Promise<string> {
	const { title, pitch, chips, name }: Card & { name: string } =
		source.kind === 'project'
			? {
					title: source.doc.title[locale],
					pitch: source.doc.pitch[locale],
					chips: source.doc.stack,
					name: `og-project-${source.doc.slug}-${locale}.png`
				}
			: {
					title: source.doc.name,
					pitch: source.doc.headline[locale],
					chips: source.doc.location[locale] ? [source.doc.location[locale]] : [],
					name: `og-profile-${locale}.png`
				};
	const svg = await satori(cardNode({ title, pitch, chips }), {
		width: WIDTH,
		height: HEIGHT,
		fonts
	});
	const png = await sharp(Buffer.from(svg)).png().toBuffer();
	return (await ingestOg(png, name)).assetId;
}

/**
 * Renders one OG PNG per locale from the entry's published doc, stores each as an `og` asset
 * and records the ids in `entry.og_assets`. Projects and the profile only; other kinds, and
 * entries without a published doc, return `null` and are left untouched.
 */
export async function generateOg(entryId: string): Promise<{ en: string; 'pt-BR': string } | null> {
	const [row] = await db
		.select({ kind: entry.kind, published: entry.published })
		.from(entry)
		.where(eq(entry.id, entryId));
	if (!row?.published || (row.kind !== 'project' && row.kind !== 'profile')) return null;
	// `published` is typed as the union of every doc; `kind` decides which one it is.
	const source = { kind: row.kind, doc: row.published } as OgSource;

	const fonts = await loadFonts();
	const [en, pt] = await Promise.all([
		renderOg(source, 'en', fonts),
		renderOg(source, 'pt-BR', fonts)
	]);

	const ogAssets = { en, 'pt-BR': pt };
	await db.update(entry).set({ ogAssets }).where(eq(entry.id, entryId));
	return ogAssets;
}
