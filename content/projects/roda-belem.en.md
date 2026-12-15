## Context

Roda Belém is a crowdsourced accessibility map for Belém, my city in the north of Brazil. I built it at UFPA in 2023: a Go API, a SvelteKit app that also targets Android, and a small landing page.

The question behind it sounds simple: "can I actually get in there?" For a wheelchair user, a blind visitor or a Deaf visitor, a vague "accessible" badge doesn't answer it.

## The problem, concrete

"Is this place accessible?" can't be answered with yes or no. A place with a ramp and no adapted bathroom works for a quick visit and fails for a long one. And what a wheelchair user needs has little to do with what a Deaf visitor needs.

There were 3 practical problems on top of that:

- **No dataset existed**, so places had to come from Google Places and the accessibility data from people who'd been there.
- **People use it on the street**, on a phone and on mobile data, so every byte it downloads has to matter.
- **Panning the map is constant.** Each pan triggers a nearby search, and the same places come back again and again.

## What I did, and why

### 12 concrete criteria instead of a star rating

I threw out the idea of a single accessibility score. Places are tagged against 12 criteria a person can act on:

|                             |                              |                                  |
| --------------------------- | ---------------------------- | -------------------------------- |
| Ramp                        | Elevator                     | Adapted bathroom                 |
| Braille signage             | Tactile paving               | Reserved parking                 |
| Adapted tables and counters | Wheelchair available on site | Libras (Brazilian Sign Language) |
| Guide dog allowed           | Online accessibility         | Assistive technology access      |

A star rating averages away exactly the detail someone needs. With criteria, a wheelchair user filters for the ramp and the bathroom, and a Deaf visitor filters for Libras. On the map, places rated accessible get green custom SVG markers, so the answer is visible before any tap.

### The geo search lives in SQL

The easy option was to load a city's places into the API and filter them in Go. I pushed it into MySQL 8 instead:

```sql
-- nearby places
WHERE ST_DISTANCE_SPHERE(POINT(lat, lng), POINT(?, ?)) <= ?
-- "every place with a ramp"
WHERE FIND_IN_SET(?, accessibility_features)
```

The API never pages a whole city into memory to throw most of it away. The accessibility filter is answered by the server too, so a phone on mobile data downloads only the matching venues.

### sqlc over an ORM

Queries live as plain SQL files, and sqlc compiles them into a typed Go package. I can read and tune the exact query that runs, and the compiler catches a column that doesn't exist. The cost is regenerating code after every query change, which is one command.

### A cuckoo filter in front of Google Places

Every map pan asks Google for nearby places, and most of them are places the API already knows. The nearby use case keeps a cuckoo filter with room for 10M place IDs and drops the ones it has already seen before enrichment. It answers "seen this one?" in constant time with very little memory, and that's what makes repeated pans cheap.

### Ports and adapters, applied where they pay

The domain declares the gateway interfaces for places, reviews and users. Use cases depend only on those, and the MySQL repositories implement them. Swapping the store touches one directory. JWT middleware guards the routes that change data.

### One app for web and Android

The front end is SvelteKit with Capacitor, so the same code runs in the browser and as an Android app. Geolocation goes through Capacitor and falls back to the browser API on the web. The Google Maps key is injected on the server and never shipped in the bundle.

## Result

It's an alpha, and it's no longer deployed. I'd rather say that plainly.

- **Working:** the map with custom markers, geolocation, nearby discovery, accessibility filtering, favourites, profile views and search.
- **The API is feature-complete:** CRUD for places, reviews and users, geo and accessibility filtering, favourites, user points and JWT auth.
- **Not wired yet:** the login form never calls the API, and review submission and the single place page were never built. Pagination only exists on review queries, and request validation is thin.

The app took 24 commits between April and July 2023, and the API took 26 between May and July. The old hosted instance is gone, and both repos run locally (the API with Docker Compose).

## What I'd keep

- Model the question the user actually asks. Concrete criteria beat a score that hides them.
- Put spatial math and filtering in the database, next to the data, and send the phone only what it shows.
- Check what you've already fetched before paying for an external API call.
