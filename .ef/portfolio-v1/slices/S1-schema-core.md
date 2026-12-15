# S1 — schema, doc types, completeness · ~8 files · new

Owns: `src/lib/server/db/schema.ts`, `src/lib/server/db/index.ts`, `src/lib/server/db/test-db.ts`, `src/lib/server/db/schema.spec.ts`, `drizzle/**`, `src/lib/content/docs.ts`, `src/lib/content/docs.spec.ts`, `src/lib/content/completeness.ts`, `src/lib/content/completeness.spec.ts`
Reads: contract/bindings.md, contract/naming.md, contract/schema.md, contract/signatures.md

Outcome: the schema exists as a generated migration; every doc kind has types, draft schemas, `emptyDoc`, and a completeness rule that the publish gate and editor badges share.
`test-db.ts` exports `createTestDb(): Promise<{ db; close() }>` — creates a uniquely named database on the local Podman Postgres (`TEST_DATABASE_URL`), applies `drizzle/` migrations, drops it on `close()`. Every DB-backed spec in later slices uses it.

**C12** · RF-024 — `drizzle-kit generate` output in `drizzle/` applies cleanly to an empty database via `createTestDb()`, and re-running `drizzle-kit generate` produces no new migration
Proof: `vp test src/lib/server/db/schema.spec.ts -t "migrations apply"`
Proof: `bunx drizzle-kit generate && git status --porcelain drizzle`

**C13** · RF-024 — two `entry` rows of kind `project` with the same non-null `slug` violate `entry_project_slug_uq`; two with `slug = null` insert fine
Proof: `vp test src/lib/server/db/schema.spec.ts -t "project slug unique"`

**C14** · RF-022 — a second `entry` row of kind `profile` violates `entry_profile_singleton_uq`
Proof: `vp test src/lib/server/db/schema.spec.ts -t "profile singleton"`

**C15** · RF-028 — a `media_bytes` row round-trips 1 MiB of random bytes through the `bytea` custom type byte-for-byte
Proof: `vp test src/lib/server/db/schema.spec.ts -t "bytea roundtrip"`

**C16** · RF-021 — for each of the 7 kinds, `draftSchemas[kind]` accepts `emptyDoc(kind)`; a project doc with `visibility: 'secret'` is rejected
Proof: `vp test src/lib/content/docs.spec.ts -t "draft schemas"`

**C17** · RF-025 — for each of the 7 kinds, `completeness(kind, emptyDoc(kind)).ok` is `false` and a filled fixture doc returns `ok: true` with `missing: []`
Proof: `vp test src/lib/content/completeness.spec.ts -t "per kind"`

**C18** · RF-023 — a `Localized` field with `en` filled and `'pt-BR'` blank (whitespace only) yields exactly `{ path, locale: 'pt-BR' }`
Proof: `vp test src/lib/content/completeness.spec.ts -t "localized half"`

**C19** · RF-025 — an optional `Localized | null` field is complete when `null`, incomplete when only one locale is filled
Proof: `vp test src/lib/content/completeness.spec.ts -t "optional localized"`

**C20** · RF-025 — a `MediaRef` with blank `alt['pt-BR']` is reported missing; a URL field `http://x.dev` is reported missing (https required)
Proof: `vp test src/lib/content/completeness.spec.ts -t "alt and https"`

**C21** · RF-024 — `db/index.ts` creates the postgres.js client once at module scope with `max` ≤ 2 (Neon pooler guidance)
Proof: `vp test src/lib/server/db/schema.spec.ts -t "client pool"`
