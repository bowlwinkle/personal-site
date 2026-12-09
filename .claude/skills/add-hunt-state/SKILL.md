---
name: add-hunt-state
description: Add a US state's hunting data (hunt units, public land, parcel lines, access programs) to Ridgeline, the private /hunt map in this repo, or check that the existing states' data services still work. Use when asked to "add <state>", "do Wyoming next", "extend the hunt map to another state", or when a state layer stops loading.
---

# Add a state to Ridgeline

Ridgeline (`src/hunt`) gets each state's data from one file in
`src/hunt/states/`. Oregon (`oregon.ts`), Idaho (`idaho.ts`) and Montana
(`montana.ts`) are the worked examples. Copy whichever is closest.

## Ground rules (from the owner, non-negotiable)

- **Official public sources only:** the state wildlife agency, state land or
  revenue offices, the state GIS library, and federal agencies (BLM, USFS,
  USFWS). Credit every one.
- **No onX data:** none of its tiles, APIs or layouts, and no scraping of any
  commercial hunting app. onX data only enters the app through the user's own
  GPX/KML export.
- **No bulk downloads** of services that don't offer them (OpenTopoMap, OSM
  tiles). State agency query services are fine at normal app use, meaning
  what's on screen or one statewide layer that refreshes every week or two.
- **No owner names or mailing addresses, ever.** Parcel lookups request an
  explicit `outFields` list: parcel id, county, acres, township/range. Never
  `outFields=*` on a parcel layer. Owner display is a separate decision the
  owner hasn't made.
- **The repo owner's working agreement (`~/.claude/CLAUDE.md`):** present a
  plan and wait for an OK before editing. Never change git state: leave the
  work uncommitted and hand over a commit message and the commands.

## 1. Find the sources

For the state, look for these. Search "<state> <agency> GIS ArcGIS REST", then
browse the agency's `/arcgis/rest/services` directory.

| Piece | Usually from | Required |
|---|---|---|
| Hunt units | State wildlife agency (deer/elk units or districts) | yes |
| Public land as shapes | State library/cadastral program, or BLM state office "Surface Management Agency" | yes |
| Parcel lines | State GIS office or revenue dept. statewide parcels | if one exists |
| Access programs | Wildlife agency (walk-in, block management, access-yes...) | if one exists |
| Closures, wildlife areas | Wildlife agency | nice to have |

The national BLM land layer already covers every state in the Classic style
and the tap lookup, so public-land shapes are what make Modern work.

## 2. Check every candidate

```sh
python3 .claude/skills/add-hunt-state/scripts/probe.py <layer-url> [...]
```

For each layer it reports the feature count, CORS for localhost, copyright,
the fields, and any fields that may hold personal data. A layer qualifies when:

- **CORS:** it shows `*` or the origin. Without CORS the browser can't use the
  layer: drop it, don't proxy.
- **Terms:** the copyright or terms allow public display. Note the credit text.
- **Size decides the mode:**
  - small enough to download once (up to ~2,000 shapes and ~2 MB simplified):
    `mode: 'whole'`
  - bigger: `mode: 'tiled'`, which needs an acres field for the overview and
    paging support
- **Values:** check them with a `returnDistinctValues=true` query on the
  agency/owner field, so every value maps to a `LandCategory`.

To see what a parcel tile looks like, fetch one `export` image and open it.
It must draw lines only, with no owner-name labels.

## 3. Write `src/hunt/states/<state>.ts`

Fill in a `HuntState` (`src/hunt/states/types.ts`):

- **`bbox`:** the state's bounding box. Tap lookups and tiled loading use it.
- **`units`:**
  - a GeoJSON query URL that asks only for the label field, with
    `outSR=4326&maxAllowableOffset=0.0003&geometryPrecision=5&f=geojson`
  - `labelField`
  - `name`: what the state calls its units ("GMUs", "hunting districts")
- **`publicLand`:**
  - the layer
  - `agencyField`
  - `where`: leaves out private and unknown
  - `mode`
  - `acresField` (tiled only)
  - `note`: what the layer leaves out
  - `categories`: a map from every agency value to `blm | usfs | state |
    fishgame | fws | tribal | federal | local`
- **`parcels`** (optional):
  - `tiles: exportTiles(service, layerId)`
  - `bounds`: the bbox
  - `lookup()`: explicit `outFields`, no owner fields
- **`lookupLand`** (optional): a tap lookup from the state's own land layer
  that returns a readable agency name. Return `null` for private.
- **`overlays`:** state-only layers. Give each a unique `id`, the `state`
  code, and a `labelField`. Access programs reuse the purple A&H style.

Then add the state to `STATES` in `src/hunt/states/index.ts`. Also update:

- the credits paragraph in `src/hunt/ui/more-panel.tsx`
- the legal-hours note in `src/hunt/ui/conditions-panel.tsx`, if the state's
  rule differs from ½ hour before sunrise to ½ hour after sunset

## 4. Verify

1. `npx tsc --noEmit -p .` and `npx eslint src/hunt --ext .ts,.tsx` (0 errors).
2. Restart the dev server on port 3000. On this machine it doesn't pick up
   edits: stop it, then run
   `PORT=3000 BROWSER=none node node_modules/react-scripts/scripts/start.js`.
3. Screenshot with Playwright, using SwiftShader flags `--use-gl=angle
   --use-angle=swiftshader --enable-unsafe-swiftshader`:
   - state-wide (zoom 6–7) and close-in (zoom 11 and 13+)
   - light and dark, desktop (1280×800) and phone (390×844)
   - tap one public and one private spot and check the place sheet: owner
     agency, parcel id/acres/county, hunt unit, and no owner names
4. Run `probe.py --states` so the new layers join the health check.

## Health check for existing states

```sh
python3 .claude/skills/add-hunt-state/scripts/probe.py --states
```

This reads every layer URL from `src/hunt/states/*.ts`. Agencies move services
now and then. If a layer fails, search for its new address and update the
state file. Don't swap in an unofficial copy.
