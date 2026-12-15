# S10 — backoffice media library, résumé, inbox, integrations · ~16 files · new

Owns: `src/routes/admin/media/**`, `src/routes/admin/resume/**`, `src/routes/admin/inbox/**`, `src/routes/admin/integrations/**`, `src/lib/remote/admin-media.remote.ts`, `src/lib/remote/admin-inbox.remote.ts`, `src/lib/remote/admin-integrations.remote.ts`, `src/lib/remote/admin-ops.spec.ts`, `src/routes/admin-ops.e2e.ts`
Reads: contract/bindings.md, contract/naming.md, contract/boundaries.md, contract/signatures.md, contract/media.md, contract/contact.md, contract/auth.md

Outcome: the owner manages media, résumé PDFs, messages and integration keys. Exports the media list used by S9's picker: `listMedia(): MediaListItem[]` (`{ assetId, kind, originalName, width, height, thumb: string /* 640 webp url */ , referenced: boolean }`) from `admin-media.remote.ts` as a `query`.
UI uses S4 primitives and S9's admin layout (render inside it; do not edit S9 files).

**C108** · RF-020 — every export of the three `admin-*.remote.ts` modules this slice owns, invoked with no `locals.user`, rejects with status 401
Proof: `vp test src/lib/remote/admin-ops.spec.ts -t "owner only"`

**C109** · RF-028 — uploading an image in `/admin/media` (client downscale → POST) adds a thumbnail to the grid; deleting an asset referenced by a draft, or only by a published snapshot, is refused with a message naming the entry; deleting an unreferenced one removes it, deletes the bytes no other asset shares and revalidates their `/media` paths (contract/media.md "Deleting")
Proof: `bunx playwright test src/routes/admin-ops.e2e.ts -g "media library"` (upload, draft refusal, removal) and `vp test src/lib/server/media/delete.spec.ts` (published-only refusal, draft refusal, bytes and revalidation, shared bytes kept)

**C110** · RF-029 — uploading a PDF for pt-BR in `/admin/resume` makes `/pt/resume.pdf` redirect to the new hash; a 5 MiB file is refused client-side before upload
Proof: `bunx playwright test src/routes/admin-ops.e2e.ts -g "resume upload"`

**C111** · RF-030 — `/admin/inbox` lists messages newest first with unread in bold and a "email not sent" badge on `notified = false`; opening one marks it read; archive hides it from the default list and shows it under the Archived filter; delete asks for confirmation and removes the row
Proof: `bunx playwright test src/routes/admin-ops.e2e.ts -g "inbox"`

**C112** · RF-031 — `/admin/integrations` shows `••••<last4>` and never the key (page HTML and load data contain no stored key); saving without a new key keeps the old one; "Test connection" shows the `{ ok, status }` result
Proof: `bunx playwright test src/routes/admin-ops.e2e.ts -g "integrations"`
