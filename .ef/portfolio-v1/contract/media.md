# Media pipeline (Q3 / Q11 / OG)

Source: ContentMedia and HostingData scout reports. sharp signatures were read locally from `node_modules/sharp/dist/index.d.mts` (A).

## Dependencies

- `sharp@^0.35` becomes a **direct** dependency. Today it is only transitive, via enhanced-img, so it is not deployed.
- `satori@0.65`. **resvg is rejected**: sharp rasterizes satori's SVG (satori README), resvg-js has not been published since 2024-03, and it would be a second native binary.
- Pin the adapter runtime to `runtime: 'nodejs24.x'`. Building with bun would otherwise auto-select the `bun1.4.x` runtime (adapter-vercel `utils.js get_default_runtime`), and sharp's Bun support is unverified.

## Client downscale (`#lib/admin/downscale.ts`, images only)

```ts
export async function downscale(file: File, maxEdge = 2560): Promise<Blob>;
// createImageBitmap(file, { imageOrientation: 'from-image', resizeWidth|resizeHeight to fit maxEdge, resizeQuality: 'high' })
// → OffscreenCanvas(w,h).getContext('2d').drawImage(bmp,0,0)
// each side max(1, round(side * scale)): a very narrow image never gets a 0 px side
// → convertToBlob({ type: alpha ? 'image/webp' : 'image/jpeg', quality: 0.9 })
//   opaque: JPEG intermediate (Safari silently turns WebP into PNG)
//   any pixel with alpha < 255 (PNG/WebP/AVIF input): WebP, or the PNG Safari makes of it, so transparency survives
// if blob.size > 4 MiB: retry at quality 0.8, then maxEdge 2048; still too big → throw 'too_large'
```

- A file already within 2560 px and 4 MiB is uploaded untouched.
- Accepted input types: `image/jpeg`, `image/png`, `image/webp`, `image/avif`. HEIC is not supported. The UI says to export JPEG.
- PDFs skip downscaling. The client rejects files over 4 MiB before upload.

## Server ingest (`#lib/server/media/ingest.ts`)

```ts
const base = sharp(bytes, { autoOrient: true, failOn: 'warning', limitInputPixels: 50_000_000 });
const meta = await base.metadata();
for (const w of [640, 1280, 1920]) {
	const r = base.clone().resize({ width: w, withoutEnlargement: true });
	avif = first of quality 50 → 35 → 20 (effort 3) whose bytes ≤ 4 MiB
	webp = first of quality 80 → 60 → 40 → 20 whose bytes ≤ 4 MiB
	// none fits → MediaError('too_large') → 413
}
// metadata (EXIF/GPS) is stripped by default when withMetadata() is not called
// hash = crypto.hash('sha256', buf) (hex); one tx:
//   an asset of the same kind with exactly these hashes exists → return it (re-upload of the same image)
//   else insert media_bytes(hash, bytes) for hashes not stored yet (on conflict do nothing),
//        insert media_asset + one media_blob(asset_id, hash, format, width, size) per distinct hash
// returns { assetId, created }: created = /media/<hash>.<ext> of the bytes stored for the first time
```

- Every stored variant is ≤ 4 MiB, so every `/media` response fits Vercel's 4.5 MB limit. Noise-like, tall images can encode larger than their input (a 2.5 MB JPEG gave a 5.8 MB WebP at quality 80), hence the quality ladder.
- Widths larger than the source collapse onto the same bytes and are stored once.
- Bytes are shared, blob rows are not: two assets whose variants have the same bytes (a 640 px export of a 1280 px image) each get every variant as their own `media_blob` row, pointing at one `media_bytes` row.
- `POST /api/admin/media` revalidates `created`: bytes deleted earlier left a cached 404 at their path.
- PDF: check the magic bytes `%PDF-`, enforce size ≤ 4 MiB, store as one `pdf` blob. No processing.
- Effort 3 is chosen because 1 vCPU and single-threaded libvips (glibc default) make effort 4 or more slow. Estimated ~1–2 s per image (C). Measure once on a preview deploy.

## Serving (`src/routes/media/[file]/+server.ts`)

- `file` must match `^[0-9a-f]{64}\.(avif|webp|png|jpg|pdf)$`, else 404. The extension must match the blob's `format`, else 404.
- `select media_bytes.bytes, media_blob.format from media_bytes join media_blob using (hash) where hash = $1 limit 1`. This is the only query that reads `bytes`.
- Headers: `Content-Type` from the format, `Cache-Control: public, max-age=31536000, immutable`, `X-Content-Type-Options: nosniff`, and `Content-Disposition: inline` for PDFs.
- `export const config = { isr: { expiration: false } }`. Durable per-path edge storage keeps re-reads off Neon. The response is ≤ 4.5 MB because inputs are capped at 4 MiB and `ingestImage` keeps every variant ≤ 4 MiB.

## Deleting (`deleteAsset` in `#lib/server/media/delete.ts`, behind `deleteMedia`)

- Refused, with `usedBy` naming each user, while the asset id appears in any entry's `draft`, `published` or `og_assets`, a `/media/<hash>` of one of its blobs that no other asset shares appears in any entry's `draft` or `published`, or a `resume_file` row points at it.
- Otherwise one tx: lock the asset and its `media_bytes` rows (`for update`; an ingest reusing bytes holds `for key share`), delete the asset (its `media_blob` rows cascade), delete the `media_bytes` no other asset uses. `media_blob.hash → media_bytes` is `on delete restrict`, so bytes another asset uses can never go.
- Then `revalidate(paths, { gone: paths })` for the deleted bytes' `/media/<hash>.<ext>`: Vercel caches the 404 a revalidation returns, so the deleted file stops being served. Failures land in `revalidation_pending` and come back as `{ ok: true, failed }` (toast).

## `MediaResolver` output (used by view models)

`srcset.avif` / `srcset.webp` = `"/media/<h640>.avif 640w, /media/<h1280>.avif 1280w, …"`, `fallback` = 1280 WebP, plus `width`/`height` from the asset (aspect ratio, which prevents CLS).

## Resume PDF

- `/admin/resume` uploads per locale (`ingestPdf`) and upserts `resume_file(locale)`. Old assets are kept and can be deleted manually.
- `[[lang=lang]]/resume.pdf/+server.ts` sends a 302 to `/media/<hash>.pdf` with `Cache-Control: no-store` and is **not** ISR, so the alias always points at the latest upload.
- Staleness (dashboard): `resume_file.uploaded_at < max(published_at)` over kinds `experience | education | certification | skill_group | profile` → warning for that locale.

## OG images (`#lib/server/og/generate.ts`)

- Generated after publish for `project` (one per locale) and `profile` (the site default, per locale).
- satori object vnodes (no JSX) at 1200×630, then `sharp(svgBuffer).png()`, then `ingestOg`, then `entry.og_assets = { en, 'pt-BR' }`.
- If one locale fails, nothing is recorded, the locale that was stored is discarded (unless it deduped to an image an entry already records) and the error is rethrown; `publish` logs it and keeps the previous images.
- A republish that replaces the images deletes the superseded ones (`discardOg` → `deleteAsset`, which purges `/media/<hash>.png`) only after its page revalidation fully succeeded, because a stale cached page would still link them. Otherwise they stay until "Revalidate everything" succeeds on every path, which sweeps every `og` asset no entry records and that is older than 10 minutes (longer than any request lives, so an in-flight publish's new images are never taken). Images of deleted entries go the same way.
- Fonts are loaded with `read()` from `$app/server`, importing the font files as assets (A for the export; B that adapter-vercel supports it, so the spike confirms it). Use static TTF/WOFF instances, not variable fonts.
- Layout: design tokens (dark), the project title, the pitch and the stack tags. Visual details come with the prototype (Q-D1).
