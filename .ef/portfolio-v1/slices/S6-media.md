# S6 — media ingest/serve, client downscale, resume alias, OG images · ~12 files · new

Owns: `src/lib/server/media/**`, `src/lib/admin/downscale.ts`, `src/lib/admin/downscale.svelte.spec.ts`, `src/lib/server/og/**`, `src/routes/media/**`, `src/routes/api/admin/media/**`, `src/routes/[[lang=lang]]/resume.pdf/**`, `static/og-fonts/**`
Reads: contract/bindings.md, contract/naming.md, contract/boundaries.md, contract/schema.md, contract/signatures.md, contract/media.md

Outcome: uploaded images become hashed AVIF/WebP variants in Postgres served immutably; PDFs are stored and aliased per locale; OG images are generated on demand by the content service's after-commit hook (`generateOg(entryId)` exported here, called by S5's publish via the signature in `contract/signatures.md`).

**C61** · RF-028 — `ingestImage` of a 3000×2000 JPEG carrying EXIF GPS stores 6 blobs: widths 640/1280/1920 × `avif`/`webp`; every blob's `hash` equals sha256(bytes) hex; no output contains EXIF (sharp `metadata().exif` undefined)
Proof: `vp test src/lib/server/media/ingest.spec.ts -t "variants"`

**C62** · RF-028 — `ingestImage` of a 500 px image stores ≤ 2 blobs (widths collapse, dedupe on hash) and ingesting the same bytes twice does not throw
Proof: `vp test src/lib/server/media/ingest.spec.ts -t "dedupe"`

**C63** · RF-029 — `ingestPdf` rejects bytes not starting with `%PDF-` and bytes over 4 MiB; accepts a 10 KB PDF as one `pdf` blob
Proof: `vp test src/lib/server/media/ingest.spec.ts -t "pdf"`

**C64** · RF-016 — `GET /media/<hash>.webp` returns 200, `content-type: image/webp`, `cache-control: public, max-age=31536000, immutable`, `x-content-type-options: nosniff`; `.avif` for a webp blob → 404; `/media/xyz.webp` → 404
Proof: `vp test src/routes/media/[file]/server.spec.ts`

**C65** · RF-016 — `src/routes/media/[file]/+server.ts` exports `config.isr.expiration === false`
Proof: `vp run build && node scripts/verify-build.mjs media-isr`

**C66** · RF-028 — `POST /api/admin/media` with an owner session and a 1 MB JPEG returns `{ assetId }`; with `content-length` > 4 MiB → 413; without session → 401
Proof: `vp test src/routes/api/admin/media/server.spec.ts`

**C67** · RF-028 — `downscale` of a 6000×4000 PNG returns a `image/jpeg` blob ≤ 4 MiB with long edge ≤ 2560
Proof: `vp test src/lib/admin/downscale.svelte.spec.ts`

**C68** · RF-015 — with resume files for both locales, `GET /resume.pdf` → 302 to `/media/<enHash>.pdf` and `GET /pt/resume.pdf` → 302 to `/media/<ptHash>.pdf`, both `cache-control: no-store`; with none uploaded → 404
Proof: `vp test src/routes/[[lang=lang]]/resume.pdf/server.spec.ts`

**C69** · RF-029 — `resumeStaleness()` reports a locale stale iff its `uploaded_at` is older than the latest `published_at` among experience/education/certification/skill_group/profile entries
Proof: `vp test src/lib/server/media/resume.spec.ts -t "staleness"`

**C70** · RF-034 — `generateOg(projectEntryId)` stores one 1200×630 PNG asset per locale and sets `entry.og_assets = { en, 'pt-BR' }` to those asset ids
Proof: `vp test src/lib/server/og/generate.spec.ts`
