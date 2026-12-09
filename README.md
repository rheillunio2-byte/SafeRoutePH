# SafeRoute PH

Disaster preparedness and emergency information for **Cagayan de Oro City, Philippines**.

SafeRoute PH is an independent project. It is **not** a government service, does **not** dispatch emergency help, and does **not** monitor live conditions. For emergencies call **911**. For current warnings use PAGASA, PHIVOLCS and CDO CDRRMD.

## Features

| Area | What it does |
|---|---|
| Emergency information | Contact directory where every entry shows a **Verified / Unverified** label, its source and the date it was checked. Advisory section that only displays entries with a source URL and date. Links to official agencies. |
| Map | Leaflet + OpenStreetMap (free, no API key). Shows **verified** facilities only by default. Unverified or demo entries appear only if you tick the box, and are labeled. Place search (OpenStreetMap Nominatim), click-to-choose area, optional "Use my location", directions via Google Maps or OpenStreetMap links, and a text fallback if the map cannot load. |
| Preparedness | Customizable go-bag checklist, family checklist, household evacuation plan (printable), personal emergency contacts, overall progress score. Saved in the browser. |
| Hazard guides | Before / during / after guides for flooding, earthquake, fire and severe weather, labeled *General guidance*. |
| Reporting | Community reporting is **not enabled** (see below). The page says so rather than faking it. |
| Reliability | Loading, error, empty and offline states. A service worker caches the app and data for offline use. Responsive, keyboard accessible, dark mode follows the system setting. |

## What is real and what is not

- **Verified contacts:** 911 and the CDRRMD mobile number are listed on the [Cagayan de Oro City Government CDRRMD page](https://cagayandeoro.gov.ph/index.php/news/the-city-hall/the-departments-and-offices/96-city-disaster-risk-reduction-management-department.html) (checked 2026-12-08, the page shows no update date).
- **Unverified contacts:** the (088) 853-9393 landline and the CDRRMD email came from an earlier version of this project and could not be confirmed. They are labeled *Unverified*.
- **Evacuation centers:** none are listed. No official list was found, and none were invented. `data/facilities.json` is empty and the map says so.
- **Advisories:** none are listed. Entries must be copied manually from an official source with URL and date.
- **Hazard guides:** general safety advice, not local instructions. Have them reviewed against NDRRMC, PHIVOLCS, PAGASA and BFP material before relying on them publicly.
- **Barangay data:** the 80-barangay list is not included because no verified dataset was added. Barangay is free text in the plan.

## Tech stack

HTML, CSS and vanilla JavaScript (no framework, no build step), Leaflet 1.9.4 from the unpkg CDN, OpenStreetMap tiles, `localStorage`, a service worker. Tests use Node's built-in test runner, so there are no npm dependencies.

```
SafeRoutePH/
  index.html  styles.css  app.js  lib.js  sw.js  manifest.webmanifest
  data/       contacts.json  facilities.json  advisories.json  guides.json  checklists.json  sources.json
  icons/
tests/        lib.test.js
scripts/      serve.mjs
```

`lib.js` holds the pure logic (validation, facility checks, progress, storage normalization) so it can be tested in Node.

## Run locally

Requires Node 18 or newer (only for the helper server and tests).

```bash
npm start      # http://localhost:5500
npm test       # 15 tests: validation, data integrity, facility rules
```

Any static server works too (the site must be served over HTTP, not opened as `file://`, because data is loaded with `fetch`). There are no environment variables and no API keys. Nothing secret is stored in the repo.

## Deploy

The `SafeRoutePH/` folder is the whole site.

- **GitHub Pages:** Settings, Pages, deploy from a branch, and choose a folder. Pages only offers `/` or `/docs`, so either rename `SafeRoutePH/` to `docs/`, or use a GitHub Actions Pages workflow that uploads `SafeRoutePH/`.
- **Netlify / Cloudflare Pages:** set the publish directory to `SafeRoutePH`.

Pages cannot set HTTP headers, so a Content-Security-Policy is set with a `<meta>` tag. Geolocation and the service worker need HTTPS (or localhost).

## Adding or updating emergency data

1. Get the information from an official source (CDRRMD, barangay, NDRRMC, DSWD, PAGASA, PHIVOLCS).
2. Edit the file in `SafeRoutePH/data/` and include `source`, `sourceUrl` (https) and the date.
3. A facility marked `"status": "verified"` must have coordinates inside Cagayan de Oro, a source, an https source URL and `lastVerified`. If any are missing, the app downgrades it to *Unverified* and the test suite fails.
4. Run `npm test`, then open a pull request. Protect the `main` branch and require review so only reviewed changes reach emergency data.

Facility record example:

```json
{ "id": "example", "name": "Name", "type": "evacuation_center", "barangay": "Barangay",
  "lat": 8.48, "lng": 124.65, "capacity": 200, "operationalStatus": "unknown",
  "status": "verified", "source": "Issuing office", "sourceUrl": "https://...", "lastVerified": "2026-12-01" }
```

## Privacy and security

- Location is optional, used only to center the map in your browser, and never stored or sent to SafeRoute PH. Searches go to OpenStreetMap's Nominatim, and map tiles load from OpenStreetMap.
- Plans, checklists and contacts stay in your browser's `localStorage`. They are not encrypted or synced. Avoid sensitive details.
- All input is trimmed, length-limited and validated. Stored data is re-validated on load. Everything is rendered with `textContent`, never `innerHTML`.
- CSP and `rel="noopener noreferrer"` on external links. The referrer policy is `strict-origin-when-cross-origin` because OpenStreetMap tile servers require a referrer (only your site's origin is sent).
- No backend exists, so there are no endpoints or admin functions to attack.

## Needs external services or datasets

| Feature | Needs |
|---|---|
| Map and search | OpenStreetMap tiles and Nominatim (free, with usage limits, see their policies) |
| Verified evacuation centers | An official dataset from CDRRMD or barangays. Not available yet |
| Live advisories, flood levels, quake alerts | Official feeds or a backend that reads them. Not implemented |
| Barangay-level information | Verified barangay data. Not added |
| Community reporting | A backend, below |

## Community reporting (not built)

Safe reporting needs a server, which a static site cannot provide. A suitable design on free tiers is Supabase (Postgres) with:

- Row Level Security: anonymous users may only insert into `reports`, and cannot read or edit others' reports.
- Rate limiting and server-side validation of text, category and coordinates (rounded to about 100 m).
- Status flow: `submitted`, `under_review`, `accepted` or `rejected`. Admins sign in with authenticated accounts and are the only ones who can change status.
- Display rules: only `accepted` reports show, always labeled *Community report* with time, and never styled or listed as an official alert.

Until that exists, the app does not accept reports.

## Known limitations

- No evacuation centers, advisories or barangay datasets are included yet.
- The map library and Nominatim could not be exercised in the development sandbox (blocked network). The map code path and its fallback were written to the Leaflet API and the fallback was tested, but test the live map once after deploying.
- Leaflet is loaded from a CDN without a Subresource Integrity hash. Add one, or vendor Leaflet into the repo, for stricter supply-chain security.
- The screenshots in `images/` show the previous interface and are no longer used in this README.

## Developer

Rheil Evans T. Lunio, Computer Science student, USTP. [github.com/rheillunio2-byte](https://github.com/rheillunio2-byte)

MIT License. See [LICENSE](LICENSE). Contributions: see [CONTRIBUTING.md](CONTRIBUTING.md).
