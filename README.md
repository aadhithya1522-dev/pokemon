# Pokémon Explorer — Out of Order: Chain, Race, Recover

A responsive red, white and charcoal field console built with HTML, CSS and beginner-readable vanilla JavaScript. Both versions share the same layout and features. Nothing is deployed. No dependencies are required to run the app.

## Run locally

Extract the ZIP, open a terminal in `pokemon-explorer`, and run:

```sh
python3 -m http.server 8000
```

Open http://localhost:8000 in your browser. Keep the terminal running. Internet access to the assignment hub is required. Do not open index.html as a file: use the local server. If 8000 is occupied, choose 8001. A failed request may indicate connectivity or the hub's CORS configuration; the app shows recovery controls rather than substituting another API.

Optional code checks (Node.js):

```sh
node --check app.js
node test.mjs
```

The test harness uses recorded responses and a small synthetic no-item chain. It does not contact the public PokéAPI, replace app fetch, or provide browser Network evidence.

## Demonstrate both modes

1. Open Bugged Version, then Run race demo. It selects Pikachu, then Bulbasaur 180 ms later.
2. Wait for both selections to settle. The older Pikachu response has an explicitly labelled 6000 ms **client processing delay**, making a stale overwrite likely. The selector remains Bulbasaur while older Pikachu information can replace it. Requests are not cancelled.
3. Switch to Fixed Version and run exactly the same demo. The same processing delay is used. Older Pikachu is ignored; Bulbasaur remains visible.
4. Open Request diagnostics to inspect tokens, real fetch durations, and ignored versus applied responses. If real network variability exceeds the delay, repeat and inspect the log; no finite client delay guarantees an inversion on every network.
5. Select Pikachu, click Simulate ability failure, and wait. Only ability fails; species, type, evolution and item continue. Retry selection removes the one-selection simulation and reloads real data.
6. Use #1 Bulbasaur to inspect two parallel type requests and a chain without item-based evolution. Try rapid #25 → #1 → #25 switching. In fixed mode only the newest token may update the display.
7. Change modes during a pending request. Every old mode's work is invalidated, including bugged-mode work.

All 1–1025 documented IDs are selectable. Names are learned from returned profiles (three initial selector labels use inspected responses). Previous/Next stays within the documented range.

## The request dependency structure

`pokemon/{selected ID}` supplies species.name, all types[].type.name, and the first abilities[] entry where is_hidden is false. Only after this parent succeeds do species, all types and ability start together. Each branch catches its own errors and Promise.allSettled joins them without destroying successful siblings.

Species supplies evolution_chain.url. The code reads the last URL path segment and reconstructs the hub's evolution-chain endpoint. Pikachu #25 actually returns chain #10; Pokémon and chain IDs must not be equated. Evolution is traversed recursively, preserving branch parent labels. All unique item names from evolution_details[].item are requested concurrently after the chain arrives. No items means an empty state and zero item requests. Conditions display the first returned evolution variant; item lookup examines all variants.

Returned external URLs are never fetched. They are only inspected for identifiers. Artwork uses `/api/pokeapi/sprite/{returned Pokémon ID}.png`; items use `/api/pokeapi/item-sprite/{returned item name}.png`, both on the assignment hub. No image-generation or external assets/fonts are required.

Type analysis displays each type's own offensive strengths, defensive weaknesses and immunities. It explicitly does not claim to compute combined dual-type multipliers.

## Planning table 1

| Request | Can run alongside others? | Waits for | Late responses |
|---|---|---|---|
| Pokémon profile | Other selections may still be active | User selection | Bugged applies; fixed ignores obsolete token |
| Species | Yes: types + ability | Profile's species.name | Same guard before writes and evolution start |
| Every type | Yes: other types + species + ability | Profile's types[].type.name | Each target independently guarded |
| First non-hidden ability | Yes: species + types | Profile's abilities[].ability.name | Old successes and failures ignored in fixed mode |
| Evolution chain | Yes: independent branches still active | Species evolution_chain.url's final ID | Guard before request and UI update |
| Every unique evolution item | Yes: sibling items | Chain's evolution_details[].item.name | Guard before request, text and image writes |
| Artwork | Yes | Profile's returned id | Guard in onload and onerror |

## Planning table 2 — suggested second-table format

The faculty's exact second-table format has not been supplied. This is a suggested format.

| UI section | Endpoint | Parameter source | Loading state | Failure behaviour |
|---|---|---|---|---|
| Profile / stats | pokemon/{id} | Current selector | Clear all old details; show placeholders | Error + Retry; dependent work skipped |
| Artwork | sprite/{id}.png | Profile id | Loading placeholder | Artwork unavailable + Retry |
| Field notes | pokemon-species/{name} | species.name | Loading notes | Own error; evolution/items blocked |
| Type analysis | type/{name}, once per type | types[].type.name | Per-type placeholders | Per-type error; siblings retained |
| Natural ability | ability/{name} | First non-hidden ability | Loading ability | Own error; all other branches retained |
| Evolution path | evolution-chain/{id} | species.evolution_chain.url | Loading path | Own error; item lookup skipped |
| Evolution item | item/{name} | Every returned evolution item | Per-item placeholders | Per-item errors; path retained; no item = explicit empty state |

## Evidence: documented versus measured versus artificial

Documentation read from the hub's `/pokeapi/docs.html`; a copy is in evidence/hub-docs.html. It specifies fixed level delays: Pokémon 2000 ms; species/type/ability 1000 ms; chain 500 ms; item 300 ms. These are not guaranteed total request durations.

Actual response snapshots and raw measurements are in evidence/*.json. One concurrent terminal sample on 29 October 2026 returned HTTP 200 for all eight requests: Pokémon #25 13645 ms, #1 12506 ms, #133 11970 ms; species Pikachu 10451 ms; electric type 11079 ms; static ability 10482 ms; chain #10 10615 ms; thunder-stone 9822 ms. These include network and response reading overhead in this execution environment. They are not browser observations, and one sample does not establish a naturally faster Pokémon. Endpoint probes were concurrent inspection, not the application's dependency-chain execution.

The race adds 6000 ms after the older profile fetch and JSON parsing finish. It does not modify server data, request parameters, or server delay. This processing wait is logged separately and does not extend the browser Network request's server response time. No delay is added during ordinary selections.

Application logs show URL, purpose, selection token, start/completion wall-clock time, HTTP status (or failure), measured fetch+JSON duration, demo processing delay, and disposition. Image HTTP status is unavailable to Image handlers and is honestly labelled as load/failure rather than invented. “Received” is an intermediate state before rendering. No aborts are used: stale requests finish and are ignored. Logs are capped at 150 displayed rows; Clear log is available.

## Three test records

### 1 — Chain and parallel execution

**Prediction:** The Pokémon response precedes species, types and ability. These independent branches overlap. Chain starts after species and item after chain.

**Observed result:** PASSED in the Node fixture harness: request timestamps prove these orderings and overlap for Pikachu, including chain 10 → thunder-stone. Live browser Fetch/XHR waterfall: PENDING user observation.

**Explanation:** Functions are invoked together before Promise.allSettled awaits them. Evolution is started inside the completed species branch, not after every sibling finishes.

### 2 — Stale-response race

**Prediction:** Under identical demo settings, bugged mode can display old Pikachu over selected Bulbasaur. Fixed mode keeps Bulbasaur; A → B → A accepts only the last A token.

**Observed result:** PASSED in the fixture harness: bugged final profile Pikachu; fixed final profile Bulbasaur; rapid A → B → A correct; obsolete work ignored across mode switches. Harness accelerates demo waits to 160/5 ms and uses deterministic fixture response times. Actual application uses 6000/180 ms. Visible browser race, image behaviour and mobile layout: PENDING user observation.

**Explanation:** Pokémon identity alone is insufficient for A → B → A. Each selection receives a unique incrementing token. Fixed mode rejects any token that differs from the newest version. A separate mode epoch invalidates work across mode changes.

### 3 — Failure and recovery

**Prediction:** Simulated ability failure leaves successful sibling sections visible; Retry reloads the current selection without simulation. Missing items skip item fetch. Old failures cannot show over a newer Pokémon.

**Observed result:** PASSED in the fixture harness: isolated ability failure and recovery, no-item skip using a synthetic no-item chain, and obsolete failed selection ignored. Actual hub snapshots were all HTTP 200; a real HTTP failure was not claimed or tested. Browser failure/retry and live Bulbasaur missing-item behaviour: PENDING user observation.

**Explanation:** response.ok is checked explicitly. Per-section catch handlers prevent one rejection from clearing unrelated data. The same guarded write function handles errors, images and placeholders.

## Verification status and limitations

- JavaScript syntax check: passed.
- Integration harness: eight checks passed; see evidence/test-results.txt.
- Hub documentation and eight actual API payloads: retrieved successfully and inspected before implementation.
- Browser preview: attempted, but localhost returned an environment authentication barrier (“Missing or invalid bearer token”). No successful rendered browser preview or screenshot is claimed.
- Mobile CSS: responsive breakpoints implemented; actual visual inspection, viewport overflow, keyboard navigation, artwork and touch usability remain pending in your browser.
- Node harness uses a minimal DOM stub, so it proves application scheduling/guard logic, not browser rendering. Synthetic fallback data for unrecorded branches is test-only and never shipped as app API data.
- Live browser CORS/connectivity, Network timing, ordinary HTTP failure UI and real image load races require browser observation. A hub outage can prevent the live demo; there is intentionally no alternate public-API fallback.

## DevTools and screenshot checklist

Open DevTools → Network → Fetch/XHR. Enable Preserve log and Disable cache while DevTools is open. Clear Network before each demonstration. Select Pikachu and wait for settlement. Inspect Initiator, request URL, Time and Waterfall. Expand response JSON to show parameter sources. Images are under Img, not Fetch/XHR. Use responsive device mode (e.g. 390 px) to inspect mobile.

Capture these yourself; no screenshots or Network evidence are fabricated:

- [ ] Pokémon response showing species, type and ability names.
- [ ] Waterfall showing profile first, overlapping species/type/ability second.
- [ ] Species response showing evolution-chain/10, followed by chain and thunder-stone requests.
- [ ] Bugged race: selected #1 with stale Pikachu on screen, plus relevant Network waterfall.
- [ ] Fixed race: selected #1 with Bulbasaur retained, plus ignored-token application log (label it application evidence separately).
- [ ] Ability simulation error with successful sibling sections; Retry recovery.
- [ ] Bulbasaur no-item empty state with no item request for that token.
- [ ] Rapid A → B → A result and mobile viewport.

## Main JavaScript functions and viva

- `selectPokemon`: creates the token, clears old sections, fetches the profile and launches parallel branches.
- `request`: logs and fetches a hub endpoint, checks response.ok, parses JSON, applies an optional labelled demo delay and rejects obsolete results.
- `permitted` / `write`: the correctness rule and guarded DOM update. Exact guard lines are commented with FIX.
- `loadSpecies` / `loadEvolution`: follow returned dependency pointers; traverse branching evolution; fetch only returned item names.
- `loadTypes` / `loadAbility`: independent sections with isolated failure handling.
- `image`: guarded asynchronous artwork/item load and error callbacks.
- `branch`: catches an error for one section without breaking siblings.
- `switchMode`: invalidates previous mode work and reloads the current selection.

**Viva answer:** “Each selection gets a ticket number. Before a response changes anything, fixed mode checks whether its ticket is still the newest. If I select A, then B, then A again, the first A has an old ticket even though its Pokémon name matches. We ignore it. Bugged mode skips that ticket check, so a slower old response can replace newer information. Await only orders work inside one chain; it does not stop two selections' chains from overlapping.”

`fetch` rejects on network failures, not ordinary HTTP 404/500 responses, so response.ok must be checked. Promise.allSettled lets successful branches remain useful when a sibling fails. Clearing old data immediately avoids showing a new profile alongside the previous selection's details in fixed mode.

## Submission checklist

- [ ] index.html, style.css and app.js included, both modes available.
- [ ] README and both planning tables included.
- [ ] Replace pending browser observations with your measured results; keep Prediction / Observed result / Explanation separate.
- [ ] Include actual Network screenshots and label application logs separately.
- [ ] Demonstrate identical race settings in both versions.
- [ ] Explain response.ok, parallel branches, dependency parameters, token checks, Retry and no-item skip.
- [ ] Do not claim synthetic/harness checks as real browser measurements.
