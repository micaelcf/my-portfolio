# Signatures

Cross-slice declarations. The modules named here export exactly these shapes, and valibot schemas must infer to the same types.

## `#lib/content/docs.ts` (isomorphic)

```ts
export type Locale = 'en' | 'pt-BR';
export const LOCALES: readonly Locale[] = ['en', 'pt-BR'];
export type Localized<T> = { en: T; 'pt-BR': T };
export type YearMonth = string; // 'YYYY-MM'
export type Period = { start: YearMonth; end: YearMonth | null }; // null = present
export type MediaRef = { assetId: string; alt: Localized<string> };

export type ProjectDoc = {
	slug: string; title: Localized<string>; pitch: Localized<string>; role: Localized<string>;
	period: Period; stack: string[];
	metrics: { label: Localized<string>; value: string }[];
	visibility: 'public' | 'confidential';
	links: { live: string | null; repo: string | null };      // both null when confidential
	anonymizedCompany: Localized<string> | null;             // confidential only, optional
	experienceId: string | null;
	cover: MediaRef | null; gallery: MediaRef[];
	body: Localized<string>;                                 // Markdown (Q15)
};
export type ExperienceDoc = {
	company: string; companyLogo: MediaRef | null; title: Localized<string>; period: Period;
	location: Localized<string>; workMode: 'onsite' | 'hybrid' | 'remote';
	summary: Localized<string>; highlights: Localized<string>[]; stack: string[];
};
export type EducationDoc = {
	institution: string; degree: Localized<string>; field: Localized<string>; period: Period;
	description: Localized<string> | null;
};
export type CertificationDoc = {
	issuer: string; name: Localized<string>; issuedAt: YearMonth; expiresAt: YearMonth | null;
	credentialUrl: string | null;
};
export type SkillGroupDoc = { name: Localized<string>; skills: string[] };
export type ProfileDoc = {
	name: string; headline: Localized<string>; bio: Localized<string>; location: Localized<string>;
	availability: Localized<string> | null; avatar: MediaRef | null;  // avatar: square-ish photo (P2 goo portrait + dock)
	timezone: string;                                                  // IANA, e.g. 'America/Sao_Paulo' — Now strip local time (P2)
	email: string; linkedinUrl: string; githubUrl: string;
};
export type DocByKind = {
	project: ProjectDoc; experience: ExperienceDoc; education: EducationDoc;
	certification: CertificationDoc; skill_group: SkillGroupDoc; profile: ProfileDoc;
};
export type EntryKind = keyof DocByKind;
/** Draft schemas: shape-valid, empty strings allowed. Used at save. */
export const draftSchemas: { [K in EntryKind]: import('valibot').GenericSchema<DocByKind[K]> };
export function emptyDoc<K extends EntryKind>(kind: K): DocByKind[K];
```

## `#lib/content/completeness.ts` (isomorphic, used by editor badges and the publish gate)

```ts
export type MissingField = { path: string; locale: Locale | null }; // locale null = non-localized field
export type Completeness = { ok: boolean; missing: MissingField[] };
export function completeness<K extends EntryKind>(kind: K, doc: DocByKind[K]): Completeness;
/** Both months filled and `end` before `start`; shared by the gate and the period field's inline error. */
export function endsBeforeStart(period: Period): boolean;
```

Rule: required strings are non-blank. A `Localized` value counts as complete only when **both** locales are non-blank. An optional `Localized` field (`| null`) is either `null` or complete. Every `MediaRef.alt` is required in both locales. URLs must be `https:`. The email must fit a `mailto:` link (dot-atom local part without `?#%&`, a dotted domain). The time zone must be a valid IANA zone (`Intl.DateTimeFormat` accepts it). `stack` and `skills` items must be unique (trimmed, case-insensitive); a repeat is reported at its index. An end month (period end, certification expiry) must not precede its start month.

## `#lib/content/markdown.ts` (isomorphic, no Node imports)

```ts
export function renderMarkdown(md: string, locale: Locale): string; // sanitized HTML, sync
```

## `#lib/content/view-models.ts` (isomorphic, the Q20 seam)

Public components take only view models. The server load and the editor preview both build them with these mappers, so the preview always matches production.

```ts
export type MediaResolver = (ref: MediaRef) => {
	srcset: { avif: string; webp: string };
	fallback: string;
	width: number;
	height: number;
} | null;
export function toProjectCardVM(
	doc: ProjectDoc,
	locale: Locale,
	media: MediaResolver
): ProjectCardVM;
export function toProjectPageVM(
	doc: ProjectDoc,
	locale: Locale,
	media: MediaResolver,
	experience: ExperienceDoc | null
): ProjectPageVM; // bodyHtml via renderMarkdown
export function toExperienceVM(
	doc: ExperienceDoc,
	locale: Locale,
	media: MediaResolver
): ExperienceVM;
export function toResumeVM(
	input: {
		profile: ProfileDoc;
		experiences: ExperienceDoc[];
		education: EducationDoc[];
		certifications: CertificationDoc[];
		skills: SkillGroupDoc[];
	},
	locale: Locale,
	media: MediaResolver
): ResumeVM;
export function toHomeVM(input: HomeInput, locale: Locale, media: MediaResolver): HomeVM;
```

The VM types are plain serializable objects declared alongside the mappers. Confidential projects map `links` to nothing and replace the company with `anonymizedCompany` when it is set.

`HomeVM` is fixed by the chosen screen (P1/P2 information-needs table):

```ts
export type HomeVM = {
	profile: {
		name: string;
		headline: string;
		bio: string;
		location: string;
		availability: string | null;
		timezone: string;
		email: string;
		githubUrl: string;
		linkedinUrl: string;
		portrait: ReturnType<MediaResolver>;
	}; // null → monogram blob fallback
	now: { role: string; company: string } | null; // experience with period.end = null, latest start
	resumeLocales: Locale[]; // locales with a resume_file row
	experiences: ExperienceVM[]; // position asc, then start desc
	featuredProjects: ProjectCardVM[]; // featured = true, position asc
	skills: { name: string; skills: string[] }[];
};
export type HomeInput = {
	profile: ProfileDoc;
	experiences: ExperienceDoc[];
	featured: ProjectDoc[];
	skills: SkillGroupDoc[];
	resumeLocales: Locale[];
};
```

## `#lib/server/content/service.ts`

```ts
export async function createEntry<K extends EntryKind>(kind: K): Promise<string>; // id
export async function saveDraft<K extends EntryKind>(
	id: string,
	kind: K,
	doc: DocByKind[K]
): Promise<void>;
export type PublishResult =
	| { ok: true }
	| { ok: false; reason: 'incomplete'; missing: MissingField[] }
	| { ok: false; reason: 'slug_taken' | 'experience_unpublished' };
export async function publish(id: string): Promise<PublishResult>;
export async function unpublish(id: string): Promise<void>;
export async function discardDraft(id: string): Promise<void>; // draft := published
export async function reorder(kind: EntryKind, orderedIds: string[]): Promise<void>;
export async function setFeatured(id: string, featured: boolean): Promise<void>;
export async function deleteEntry(id: string): Promise<void>; // unpublished only
/** "Revalidate everything": `revalidateAll`, then, only if nothing failed, `discardUnrecordedOg`. */
export async function revalidateEverything(): Promise<{ failed: string[] }>;
```

## `#lib/server/content/public.ts` (reads `published` only, never `draft`, never `bytes`)

```ts
export async function getHomeData(): Promise<HomeInput & { mediaIndex: MediaIndex }>;
export async function getProjectBySlug(
	slug: string
): Promise<{ doc: ProjectDoc; experience: ExperienceDoc | null; mediaIndex: MediaIndex } | null>;
export async function listProjects(): Promise<{ docs: ProjectDoc[]; mediaIndex: MediaIndex }>;
export async function getResumeData(): Promise<ResumeInput & { mediaIndex: MediaIndex }>;
export type MediaIndex = Record<
	string /* assetId */,
	{
		width: number | null;
		height: number | null;
		blobs: { hash: string; format: string; width: number | null }[];
	}
>;
export function resolverFromIndex(index: MediaIndex): MediaResolver;
```

## `#lib/server/revalidate.ts`

```ts
export type Change = { kind: EntryKind; slug?: string | null; previousSlug?: string | null };
export function pathsFor(change: Change): string[]; // both locales, see boundaries.md
export async function revalidate(
	paths: string[],
	options?: { gone?: string[] } // a 404 on these is success
): Promise<{ failed: string[] }>; // failures persist in `revalidation_pending`
export async function revalidateAll(): Promise<{ failed: string[] }>; // public paths + pending
```

## `#lib/server/media/ingest.ts`

```ts
export async function ingestImage(
	bytes: Uint8Array,
	originalName: string
): Promise<{ assetId: string }>;
export async function ingestPdf(
	bytes: Uint8Array,
	originalName: string
): Promise<{ assetId: string; hash: string }>;
export async function ingestOg(png: Uint8Array, name: string): Promise<{ assetId: string }>;
```

## `#lib/server/og/generate.ts` (called by `service.publish` after commit)

```ts
export async function generateOg(entryId: string): Promise<{ en: string; 'pt-BR': string } | null>; // asset ids; null for kinds without OG
export async function discardOg(ids: string[]): Promise<void>; // deleteAsset each; recorded ones are refused
export async function discardUnrecordedOg(): Promise<void>; // og assets no entry records, older than 10 min
```

## `#lib/server/crypto/secrets.ts`, `#lib/server/integrations.ts`

```ts
export function encryptSecret(plain: string): string; // 'v1.<iv>.<tag>.<ct>'
export function decryptSecret(token: string): string; // throws on tamper
export type OpenAIConfig = { baseUrl: string; model: string; apiKey: string };
export type ResendConfig = { fromAddress: string; toAddress: string; apiKey: string };
export async function getOpenAI(): Promise<OpenAIConfig | null>;
export async function getResend(): Promise<ResendConfig | null>;
export async function saveIntegration(
	kind: 'openai' | 'resend',
	config: Record<string, string>,
	apiKey: string | null
): Promise<void>; // null = keep existing key
export type IntegrationView = {
	kind: 'openai' | 'resend';
	config: Record<string, string>;
	secretLast4: string;
	updatedAt: string;
};
export async function listIntegrations(): Promise<IntegrationView[]>;
export async function testIntegration(
	kind: 'openai' | 'resend'
): Promise<{ ok: boolean; status: number }>;
export function deriveKey(label: 'contact-token' | 'ip-hash'): Buffer; // lives in crypto/secrets.ts
```

## `#lib/server/media/resume.ts`

```ts
export async function resumeStaleness(): Promise<{ en: boolean; 'pt-BR': boolean }>;
export async function currentResume(locale: Locale): Promise<{ hash: string } | null>;
```

## `#lib/server/auth/guard.ts`

```ts
export function requireOwner(): import('better-auth').User; // reads getRequestEvent().locals; throws error(401) otherwise
```
