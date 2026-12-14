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
// → convertToBlob({ type: 'image/jpeg', quality: 0.9 })   // JPEG intermediate: Safari silently turns WebP into PNG
// if blob.size > 4 MiB: retry at quality 0.8, then maxEdge 2048; still too big → throw 'too_large'
```

- Accepted input types: `image/jpeg`, `image/png`, `image/webp`, `image/avif`. HEIC is not supported. The UI says to export JPEG.
- PDFs skip downscaling. The client rejects files over 4 MiB before upload.

## Server ingest (`#lib/server/media/ingest.ts`)

```ts
const base = sharp(bytes, { autoOrient: true, failOn: 'warning', limitInputPixels: 50_000_000 });
const meta = await base.metadata();
for (const w of [640, 1280, 1920]) {
	const r = base.clone().resize({ width: w, withoutEnlargement: true });
	avif = await r.clone().avif({ quality: 50, effort: 3 }).toBuffer({ resolveWithObject: true });
	webp = await r.clone().webp({ quality: 80 }).toBuffer({ resolveWithObject: true });
}
// metadata (EXIF/GPS) is stripped by default when withMetadata() is not called
// hash = crypto.hash('sha256', buf) (hex); one tx: insert media_asset + 6 media_blob (on conflict (hash) do nothing)
```

- Widths larger than the source collapse onto the same bytes, and the hash conflict dedupes them.
- PDF: check the magic bytes `%PDF-`, enforce size ≤ 4 MiB, store as one `pdf` blob. No processing.
- Effort 3 is chosen because 1 vCPU and single-threaded libvips (glibc default) make effort 4 or more slow. Estimated ~1–2 s per image (C). Measure once on a preview deploy.

## Serving (`src/routes/media/[file]/+server.ts`)

- `file` must match `^[0-9a-f]{64}\.(avif|webp|png|jpg|pdf)$`, else 404. The extension must match the blob's `format`, else 404.
- `select bytes, format from media_blob where hash = $1`. This is the only query that reads `bytes`.
- Headers: `Content-Type` from the format, `Cache-Control: public, max-age=31536000, immutable`, `X-Content-Type-Options: nosniff`, and `Content-Disposition: inline` for PDFs.
- `export const config = { isr: { expiration: false } }`. Durable per-path edge storage keeps re-reads off Neon. The response is ≤ 4.5 MB because inputs are capped at 4 MiB and variants are smaller.

## `MediaResolver` output (used by view models)

`srcset.avif` / `srcset.webp` = `"/media/<h640>.avif 640w, /media/<h1280>.avif 1280w, …"`, `fallback` = 1280 WebP, plus `width`/`height` from the asset (aspect ratio, which prevents CLS).

## Resume PDF

- `/admin/resume` uploads per locale (`ingestPdf`) and upserts `resume_file(locale)`. Old assets are kept and can be deleted manually.
- `[[lang=lang]]/resume.pdf/+server.ts` sends a 302 to `/media/<hash>.pdf` with `Cache-Control: no-store` and is **not** ISR, so the alias always points at the latest upload.
- Staleness (dashboard): `resume_file.uploaded_at < max(published_at)` over kinds `experience | education | certification | skill_group | profile` → warning for that locale.

## OG images (`#lib/server/og/generate.ts`)

- Generated after publish for `project` (one per locale) and `profile` (the site default, per locale).
- satori object vnodes (no JSX) at 1200×630, then `sharp(svgBuffer).png()`, then `ingestOg`, then `entry.og_assets = { en, 'pt-BR' }`.
- Fonts are loaded with `read()` from `$app/server`, importing the font files as assets (A for the export; B that adapter-vercel supports it, so the spike confirms it). Use static TTF/WOFF instances, not variable fonts.
- Layout: design tokens (dark), the project title, the pitch and the stack tags. Visual details come with the prototype (Q-D1).
