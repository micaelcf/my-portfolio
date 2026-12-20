# Rebuilding the DNS dashboard

We met at 10:30 to agree on the 16:9 hero layout, and shipped by 18:00.[^1]

## Context

The old dashboard rendered **every zone** on load. See the [project index](/projects/dns) or the
[public docs](https://example.com/docs). A [malicious link](javascript:alert(1)) must lose its href.

<script>alert(1)</script>

Inline raw HTML <img src="x" onerror="alert(1)"> is dropped.

![Zone list after the rewrite](/media/3f2a9c1b.webp)

> [!NOTE]
> Zones are paginated server-side.

> [!TIP]
> Use the search box to jump to a record.

> [!WARNING]
> Deleting a zone cannot be undone.

> [!FOO]
> Unknown markers stay plain quotes.

## Results

| Metric          | Before | After |
| --------------- | -----: | ----: |
| First paint     |  4.2 s | 0.9 s |
| Zones per page  |    all |    50 |

- [x] Paginate zones
- [ ] Virtualize records

## Code

```ts
export function zonesPage(page: number, size = 50): { from: number; to: number } {
	return { from: page * size, to: (page + 1) * size };
}
```

```svelte
<script lang="ts">
	let { zones }: { zones: string[] } = $props();
</script>

{#each zones as zone (zone)}<li>{zone}</li>{/each}
```

```sql
SELECT name, ttl FROM zone WHERE owner_id = $1 ORDER BY name LIMIT 50;
```

```bash
curl -s https://example.com/api/zones | jq '.[0].name'
```

```klingon
Qapla'! unknown languages render as plain text.
```

[^1]: Including the review, which took most of the afternoon.

```diagram wide The worker picks a job up
<svg viewBox="0 0 400 120"><title>Queue to worker</title>
  <rect x="10" y="30" width="120" height="60" rx="10" class="fill accent"/>
  <text x="70" y="65" class="mid b">Queue</text>
  <path d="M130 60 H262" class="flow accent" marker-end="url(#arrow-accent)"/>
  <rect x="270" y="30" width="120" height="60" rx="10"/>
  <text x="330" y="65" class="mid">Worker</text>
</svg>
```

```chart Lower is better
title: p95 latency
unit: ms
Before | 840
After | 120 | accent
```
