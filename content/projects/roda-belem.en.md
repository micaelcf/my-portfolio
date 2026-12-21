Roda Belém is an accessibility map for Belém, my city in the north of Brazil, built as a university team project at UFPA in 2023, and only part of it works. You open it, it finds you, and it drops a pin on every place around you, asking its own database first and going to Google only when it knows fewer than 16 places around you. A 32 MiB cuckoo filter remembers 10 million Google place IDs, where the Bloom filter it replaced took about 114 MiB, sized for 100 million. The part that was the whole point, people tagging a place against 12 accessibility criteria so others know whether they can get in, never got past the screens.

I wrote all of the code (a Go API, a SvelteKit app with an Android shell, and a small landing page), did the research and made the product calls, and my teammates built the presentation and went out to talk with people about the app. So every bug in this article is mine, which makes it easier to write about.

## A star can't tell you about the bathroom

"Is this place accessible?" has no yes or no answer. A restaurant with a ramp and no adapted bathroom works for a coffee and fails for a dinner, and what a wheelchair user needs has little to do with what a Deaf visitor needs. So, next to the usual star rating, a review carries a checklist of concrete criteria, things a person can check at the door. I started from a list of 15 and kept 12 on the screen:

|                             |                              |                                  |
| --------------------------- | ---------------------------- | -------------------------------- |
| Ramp                        | Elevator                     | Adapted bathroom                 |
| Braille signage             | Tactile paving               | Reserved parking                 |
| Adapted tables and counters | Wheelchair available on site | Libras (Brazilian Sign Language) |
| Guide dog allowed           | Online accessibility         | Assistive technology access      |

Wide circulation areas, adapted telephones and video intercom were the ones I commented out. A wheelchair user would filter by ramp and a Deaf visitor by Libras, one criterion at a time. The chips for that filter are on the screen, and they were never wired to a query.

## Our database first, Google second

Nearby discovery is the flow that works end to end, and most of the engineering went there. On open, the app gets your location (through Capacitor on a phone, the browser API everywhere else), centres the map and asks the API for places around you. Moving the map doesn't fire anything. You tap "Search here", the app measures the map from corner to corner and sends that as the radius, which is the whole diagonal, so about twice what the screen needs. I only saw that rereading the code for this article.

The API asks MySQL first, with a distance query. If 16 or more places come back, that's the answer and Google is never called. With 15 or fewer, the app asks again with a flag on, and the API calls Google's nearby search, saves the places it hasn't seen yet and returns them. The app draws up to 70 of them, each a custom SVG pin with Google's category icon inside, so a pharmacy reads as a pharmacy before you tap anything.

```diagram wide The app asks our own database first and calls Google only when fewer than 16 places come back
<svg viewBox="0 0 720 336">
  <title>Nearby discovery: database first, Google as the fallback</title>
  <edge d="M158 84 H192" class="c1" packet="1.6"/>
  <edge d="M366 84 H400" class="ok" packet="1.6" delay="0.4"/>
  <edge d="M544 84 H578" class="ok" packet="1.6" delay="0.8"/>
  <edge d="M281 132 V196" class="warn"/>
  <edge d="M366 248 H400" class="c3" packet="1.8"/>
  <edge d="M544 248 H578" class="c3" packet="1.8" delay="0.6"/>
  <edge d="M647 200 V136" class="accent" packet="1.8" delay="1.2" label="new places" lx="647" ly="172"/>
  <node x="8" y="36" w="150" h="96" icon="phone" label="App" sub="tap Search here" class="c1"/>
  <node x="196" y="36" w="170" h="96" icon="database" label="Our database" sub="places in the radius" class="c5"/>
  <node x="404" y="36" w="140" h="96" icon="check" label="16 or more" sub="Google not called" class="ok"/>
  <node x="582" y="36" w="130" h="96" icon="pin" label="Map" sub="up to 70 pins" class="c1"/>
  <node x="196" y="200" w="170" h="96" icon="refresh" label="15 or fewer" sub="the app asks again" class="warn"/>
  <node x="404" y="200" w="140" h="96" icon="globe" label="Google Places" sub="nearby search" class="c3"/>
  <node x="582" y="200" w="130" h="96" icon="filter" label="Cuckoo filter" sub="saves new IDs only" class="accent"/>
  <step n="1" x="22" y="36" class="c1"/>
  <step n="2" x="210" y="36" class="c5"/>
  <step n="3" x="210" y="200" class="warn"/>
  <step n="4" x="418" y="200" class="c3"/>
  <step n="5" x="596" y="200"/>
  <text x="360" y="326" class="sm mid muted">The next search in the same area stops at step 2.</text>
</svg>
```

Why ask our own database first? Because every Google call costs money and time, and a city doesn't move much: the shops around the Ver-o-Peso market are the same ones tomorrow. After one search fills a neighbourhood, the next one there is answered by MySQL alone.

## A Bloom filter sized for the planet

Google sends back places the database already has, and checking each one with a query costs a round trip per result. So the nearby use case keeps a filter in memory with every Google place ID it has saved. It answers "definitely new" or "probably seen", and only the new ones get written.

My first version, in May, was a Bloom filter sized for 100 million IDs at a 1% false-positive rate. That's about 114 MiB of memory to remember the places of one city, and Belém doesn't have 100 million places, I checked. In June I swapped it for a cuckoo filter sized for 10 million IDs, which takes 32 MiB. I wanted this ready for production and for thousands of users from day one, and the cuckoo filter was the cheapest and fastest option that needed nothing new around it. A lookup reads two small buckets, where the Bloom filter checked seven bits spread across 114 MiB. With 16-bit fingerprints it also says "seen" by mistake about once in 10,000 lookups instead of once in 100, and here a false "seen" means a real place never gets saved.

```chart Sizing the filter for a city, and switching structure, took it from about 114 MiB to 32
title: Memory of the place-ID filter
unit: MiB
Bloom filter, 100 million IDs | 114 | bad
Cuckoo filter, 10 million IDs | 32 | accent
```

The swap replaced one file in the infrastructure layer and the line in `main` that builds the filter, and nothing else in the flow changed. It also killed a bug in my Bloom version: its reload read the saved file one byte per 64-bit word, so after a restart it would have remembered nothing useful. The cuckoo library brings its own encode and decode.

This part still has holes. The filter is saved to disk only when someone calls an open endpoint, nothing saves it on shutdown, and the place ID column has no unique constraint, so a restart without a save would happily duplicate places.

## My query squashed Belém north to south

The distance query has a mistake I'm a bit proud of finding and less proud of writing. MySQL reads `POINT(x, y)` as longitude, then latitude, and I wrote latitude first, for the stored places and for the search centre:

```sql
-- what I wrote
WHERE ST_DISTANCE_SPHERE(POINT(lat, lng), POINT(?, ?)) <= ?
-- what MySQL expects
WHERE ST_DISTANCE_SPHERE(POINT(lng, lat), POINT(?, ?)) <= ?
```

In Belém the query runs, because our longitude, -48.5, is also a valid latitude, and it measures wrong. A north-south distance gets treated like an east-west one at latitude 48, so a place 1 km north comes out as 663 m away and the search circle turns into an ellipse about 1.5 times taller than it is wide. Anywhere with a longitude past 90°, like most of Asia, the query fails outright.

```diagram With latitude in the longitude slot, north-south distances shrink by a third and the search reaches 1.5 km north
<svg viewBox="0 0 720 312">
  <title>The search circle I meant and the ellipse MySQL measured</title>
  <text x="180" y="22" class="caps muted mid">What I meant</text>
  <text x="180" y="42" class="sm mono mid">POINT(lng, lat)</text>
  <circle cx="180" cy="180" r="80" class="c1 fill"/>
  <line x1="180" y1="180" x2="260" y2="180" class="c1 dash"/>
  <line x1="180" y1="180" x2="180" y2="100" class="c1 dash"/>
  <text x="222" y="196" class="sm mid">1 km</text>
  <text x="188" y="142" class="sm">1 km</text>
  <icon name="pin" x="168" y="156" class="c1"/>
  <text x="540" y="22" class="caps bad mid">What MySQL measured</text>
  <text x="540" y="42" class="sm mono mid">POINT(lat, lng)</text>
  <ellipse cx="540" cy="180" rx="80" ry="121" class="bad fill"/>
  <circle cx="540" cy="180" r="80" class="muted ghost"/>
  <line x1="540" y1="180" x2="620" y2="180" class="bad dash"/>
  <text x="628" y="184" class="sm">1 km east</text>
  <line x1="510" y1="59" x2="534" y2="59" class="bad"/>
  <text x="504" y="63" class="sm end">reaches 1.5 km north</text>
  <line x1="546" y1="100" x2="608" y2="100" class="warn dash"/>
  <circle cx="540" cy="100" r="5" class="warn solid"/>
  <text x="614" y="96" class="sm b">1 km north</text>
  <text x="614" y="112" class="sm b">reads 663 m</text>
  <icon name="pin" x="528" y="156" class="bad"/>
</svg>
```

## The review side breaks in three places

The accessibility filter in the API is the other half of the product, and it can't work as it is. In June I stored the criteria in their own table, one row per review and criterion. Seventeen days later I dropped it for a comma-separated text column on the review, matched with MySQL's `FIND_IN_SET`, to skip a join. That trade gives up an index, since `FIND_IN_SET` can't use one, and at this size I was fine with that.

Then three small mistakes stacked on top of it. The query reads `accessibilityFeatures`, and the column is `accessibility_features`. The insert builds a nullable string without marking it valid, so every new review stores NULL. And the endpoint that adds a criterion appends with `CONCAT`, and `CONCAT` with a NULL is still NULL. I picked sqlc over an ORM so my queries would be plain SQL compiled into typed Go, and it generated a typed function around the wrong column name without a word. There are no tests in either repo, which is how all three got through.

## One codebase, two builds that disagreed

I wanted one SvelteKit codebase for the browser and for Android through Capacitor, and in 2023 that was harder than it sounds. The web build wanted server rendering, so the Google Maps key could come from a server variable at request time. The Android build wanted a static, prerendered app, so for seven weeks I compiled the key into the client to make the map load on a phone, and in July I moved it back to the server. The SvelteKit adapter went back and forth between auto, Vercel and Node until the last day. I also changed UI kits twice, Konsta to Skeleton to Flowbite, the last one together with the jump to Svelte 4 a week after it came out.

On the API side I practised ports and adapters in a small study repo first, then used it for real: the domain declares gateways and the MySQL repositories implement them. The nearby use case still takes the Google client and the cuckoo filter as concrete types, which was fine for a three-month project.

## What works and what is only a screen

```diagram wide One flow works from the phone to the database; everything else stops at the screen or at the API
<svg viewBox="0 0 720 368">
  <title>Working flow, screens without logic, and API endpoints the app never uses</title>
  <group x="8" y="24" w="340" h="228" label="Works end to end" icon="check" class="ok"/>
  <node x="24" y="48" w="150" h="90" icon="web" label="Map" sub="Google Maps" class="ok"/>
  <node x="184" y="48" w="150" h="90" icon="pin" label="Custom pins" sub="category icon inside" class="ok"/>
  <node x="24" y="148" w="150" h="90" icon="phone" label="Geolocation" sub="Capacitor or browser" class="ok"/>
  <node x="184" y="148" w="150" h="90" icon="search" label="Nearby discovery" sub="database first" class="ok"/>
  <group x="372" y="24" w="340" h="228" label="Screens only" icon="warning" class="warn"/>
  <node x="384" y="48" w="156" h="56" icon="search" label="Search" sub="box never read" class="warn"/>
  <node x="548" y="48" w="156" h="56" icon="filter" label="Filters" sub="not wired" class="warn"/>
  <node x="384" y="112" w="156" h="56" icon="bell" label="Favourites" sub="fake cards" class="warn"/>
  <node x="548" y="112" w="156" h="56" icon="user" label="Profile" sub="empty page" class="warn"/>
  <node x="384" y="176" w="156" h="56" icon="lock" label="Login" sub="no API call" class="warn"/>
  <node x="548" y="176" w="156" h="56" icon="edit" label="Reviews" sub="static mock" class="warn"/>
  <group x="8" y="276" w="704" h="84" label="API endpoints the app never calls" icon="server" class="c2"/>
  <node x="24" y="298" w="216" h="50" icon="list" label="Reviews" sub="filter broken" class="c2"/>
  <node x="252" y="298" w="216" h="50" icon="users" label="Users, favourites" sub="never called" class="c2"/>
  <node x="480" y="298" w="216" h="50" icon="key" label="JWT auth" sub="header mismatch" class="c2"/>
</svg>
```

The map, the pins, geolocation and nearby discovery work. Search, the filter chips, favourites, the profile and the review form are screens: the search box is bound to a variable nobody reads, favourites shows placeholder cards, and the profile page is an empty file. The login form never calls the API, and its email check also rejects every real address. If you deny the location permission, the map opens in Rio de Janeiro, a bold default for an app called Roda Belém.

The API has endpoints for places, reviews, users, favourites and points behind JWT, and they'd have needed work before the app could call them. The app sends the token bare, the middleware expects `Bearer` in front of it and splits on the space, so the first authenticated request would have panicked. Deleting places and users is left open, and the points endpoint lets any logged-in user set any user's points to any value.

Nothing is deployed anymore. Both repos run locally: Docker Compose gives you MySQL and a Go dev container, and you start the API inside it. The Android shell is configured, but its manifest never asks for the location permission, so I won't claim it ran on a phone.

## What I took from a half-finished map

- Ask your own data first and pay the external API only for the gap. The 16-place threshold is the best decision in this repo, and it took one `if`.
- Size a structure for the problem in front of you. A filter for 100 million places in one city spent most of its 114 MiB on places that don't exist.
- Test a geo query with one real coordinate before trusting it. A single point 1 km north would have caught `POINT(lat, lng)` in a minute.
- Wire one feature to the database before drawing the next screen. Favourites, profile and login are screens because I built the shell of everything first.
