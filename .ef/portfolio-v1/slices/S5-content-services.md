# S5 — content service, public read model, revalidation, view models, seed · ~12 files · new

Owns: `src/lib/server/content/**`, `src/lib/server/revalidate.ts`, `src/lib/server/revalidate.spec.ts`, `src/lib/content/view-models.ts`, `src/lib/content/view-models.spec.ts`, `src/lib/content/__fixtures__/docs.ts`, `scripts/seed.ts`
Reads: contract/bindings.md, contract/naming.md, contract/boundaries.md, contract/schema.md, contract/signatures.md

Outcome: entries move through draft → published → unpublished under the gate; public reads see published snapshots only; every publish revalidates the right paths in both locales; view models are the one seam both ISR and the editor preview render from.
`scripts/seed.ts` (`vpx scripts/seed.ts --target e2e|dev`) resets the target DB, inserts a complete published profile, 3 experiences (one current), 3 projects (one confidential, one draft-only), skills, education, a certification, and — for `e2e` — an owner `user`/`session` and writes the signed session cookie to `.data/e2e-session.json`. No application route is added for this.
Fixture docs in `__fixtures__/docs.ts` are shared with S1/S8/S9 specs (complete doc per kind).

**C47** · RF-024 — `saveDraft` updates `draft` and `draftUpdatedAt` only; `published`, `publishedAt` and `slug` are unchanged
Proof: `vp test src/lib/server/content/service.spec.ts -t "save draft"`

**C48** · RF-025 — `publish` of an entry whose draft fails completeness returns `{ ok: false, reason: 'incomplete', missing }` with the same `missing` as `completeness()`, and `published` stays `null`
Proof: `vp test src/lib/server/content/service.spec.ts -t "gate"`

**C49** · RF-024 — `publish` of a complete draft sets `published` deep-equal to `draft`, `publishedAt` non-null, and (projects) `slug = draft.slug`
Proof: `vp test src/lib/server/content/service.spec.ts -t "publish"`

**C50** · RF-021 — publishing a project whose slug another published project holds returns `slug_taken`; linking an unpublished experience returns `experience_unpublished`; neither writes
Proof: `vp test src/lib/server/content/service.spec.ts -t "project rules"`

**C51** · RF-024 — `unpublish` nulls `published`, `publishedAt`, `slug`; `discardDraft` makes `draft` deep-equal `published`; `deleteEntry` on a published entry throws and deletes nothing
Proof: `vp test src/lib/server/content/service.spec.ts -t "transitions"`

**C52** · RF-010 — after a successful publish, `revalidate` is called once with `pathsFor(change)`; a `revalidate` that rejects does not roll back the publish and its failed paths are returned to the caller
Proof: `vp test src/lib/server/content/service.spec.ts -t "revalidate after commit"`

**C53** · RF-010 — `pathsFor` returns exactly the `contract/boundaries.md` table for each of the 7 kinds, including `/pt` variants and `__data.json` twins, the previous slug on slug change, `/projects` and the linked project pages for experiences, and only `/` for testimonials; `gonePathsFor` returns the unpublished or previous project page
Proof: `vp test src/lib/server/revalidate.spec.ts -t "paths"`

**C54** · RF-010 — `revalidate(paths)` with `VERCEL=1` sends one `HEAD` per path to `ORIGIN + path` with header `x-prerender-revalidate: BYPASS_TOKEN`, returns non-2xx/timeouts in `failed` (a 404 only on a `gone` path is success); without `VERCEL` it sends nothing. Failed paths persist in `revalidation_pending` until a later success, and `revalidateAll` replays them, so a retired project page whose unpublish/slug-change revalidation failed is still repaired
Proof: `vp test src/lib/server/revalidate.spec.ts -t "requests"`

**C55** · RF-002 — after publish(v1) then saveDraft(v2), `getProjectBySlug` and `listProjects` return v1; an unpublished project is absent; no public query selects `media_blob.bytes`
Proof: `vp test src/lib/server/content/public.spec.ts -t "published only"`

**C56** · RF-055 — `getHomeData()` returns profile, experiences ordered by `position` then start desc, only `featured` published projects ordered by `position`, skills, `resumeLocales`, and a `mediaIndex` covering every referenced asset — in one call
Proof: `vp test src/lib/server/content/public.spec.ts -t "home data"`

**C57** · RF-051 — `toHomeVM` sets `now` to the experience with `period.end = null` and the latest `start`, and `null` when every experience has ended
Proof: `vp test src/lib/content/view-models.spec.ts -t "now"`

**C58** · RF-056 — `toHomeVM` returns `profile.portrait = null` when `avatar` is null
Proof: `vp test src/lib/content/view-models.spec.ts -t "no avatar"`

**C59** · RF-021 — `toProjectCardVM` for a confidential project has no live/repo links and shows `anonymizedCompany` in place of the experience company when set
Proof: `vp test src/lib/content/view-models.spec.ts -t "confidential"`

**C60** · RF-033 — `reorder(kind, ids)` sets `position` 0..n-1 in the given order; `setFeatured` flips the flag and revalidates `/`, `/pt`, `/projects`, `/pt/projects`
Proof: `vp test src/lib/server/content/service.spec.ts -t "list metadata"`
