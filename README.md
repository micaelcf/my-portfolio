# micaelcf.tech

The source of [micaelcf.tech](https://micaelcf.tech), the portfolio of Micael Lima, a senior
full-stack engineer in Belém, Brazil. It has his case studies at
[/projects](https://micaelcf.tech/projects) and his résumé at
[/resume](https://micaelcf.tech/resume), in English and Brazilian Portuguese (under `/pt`), plus a
backoffice at `/admin` where he edits the content.

## Stack

- SvelteKit and Svelte 5, on Bun, with Tailwind CSS 4
- PostgreSQL through Drizzle ORM, sign-in with better-auth (GitHub)
- wuchale for the UI strings, Markdown with custom diagram and chart blocks for case-study bodies
- Vite+ (`vp`) for dev, build, format, lint and tests (Vitest and Playwright)

## Run it locally

You need [Bun](https://bun.sh), [Vite+](https://viteplus.dev) and Podman (or Docker) for the
database.

```sh
vp install
cp .env.example .env               # fill in the values it lists
bun run db:start                   # PostgreSQL in a container
vpx scripts/seed.ts --target dev   # migrations plus the real content from content/
vp dev
```

Checks before a change goes in:

```sh
vp check        # format, lint and types
vp run check    # svelte-check
vp test --run   # unit and component tests
bun run test:e2e
```

## Content

The published content lives in `content/` as files: the profile, the experience, the education,
and one `.ts` plus an English and a Portuguese Markdown body for each case study.
`scripts/content-import.ts` loads it into an empty production database, and the backoffice edits
it after that.

Everything written under Micael's name follows the voice guide in [`docs/voice/`](docs/voice/):
start with [`voice.md`](docs/voice/voice.md), then [`articles.md`](docs/voice/articles.md) for
case studies and [`visuals.md`](docs/voice/visuals.md) for diagrams and charts. Before
publishing, run `vp run voice:lint` on the text and `vpx scripts/visual-preview.ts <file>` to
render a body's visuals.
