# TripGenius AI

<img src="public/tripgenius-logo.svg" width="64" height="64" alt="TripGenius AI logo">

[Open the live app](https://tripgenius-planner.vercel.app/)

TripGenius AI is a travel planning app built with React, Vite, Tailwind CSS, Framer Motion, Recharts, Node.js and Express. It includes six curated destination guides with original travel imagery, a trip planner, a contextual assistant, and saved trip management.

## What's included

- A black and deep orange dark theme, with the existing light palette unchanged.
- A searchable political world atlas with country labels, zoom, and destination pins. The assistant keeps replies inside its scrolling chat panel.
- Multi-city routes with city nights, explicit transfer estimates, and a combined budget. Compare two trips by cost, travel hours, and full destination days.
- Bookings linked to itinerary days, group expense splitting with suggested settlements, and private backup plans.
- A self-contained offline itinerary export. Booking references are excluded by default.
- Email sign-in with persistent, revocable sessions. The live deployment uses a dedicated Neon PostgreSQL database.

The live assistant is in destination-guide mode. Gemini and Google sign-in are optional integrations and are not enabled on the hosted demo.

## Run locally

Use Node.js 24 LTS. On Windows, the included **Start TripGenius.cmd** installs dependencies on the first run. You can also run these commands from this directory:

```sh
npm ci
npm run dev
```

Open <http://localhost:4173>. Create an account, enter an origin and destination, pick up to 14 travel days, and save the resulting itinerary. Development stores accounts, wishlist items, trips, budgets, journals, collaborations, and reviews in `data/tripgenius.sqlite`. No API keys are required for the six interactive demo guides or the planning calculator. Set a local JWT_SECRET to preserve sign-in across app restarts.

```sh
npm test
npm run build
npm start
```

The production client build is in `dist/`. Express serves it and the API from the same origin. `npm start` defaults to local demo mode unless `NODE_ENV=production` is set.

## Integration setup

Copy `.env.example` to `.env` and fill in the providers you want to enable. Restart the app after changing configuration.

| Integration | Setup | Behavior |
| --- | --- | --- |
| Gemini | Add `GEMINI_API_KEY` and optionally `GEMINI_MODEL` | Generates day-by-day plans and powers the contextual travel assistant. With no key, the app labels the destination-guide planner and assistant. |
| Google sign-in | Set `GOOGLE_CLIENT_ID` and `GOOGLE_CLIENT_SECRET` | Create a Web application client and register `APP_URL/api/auth/google/callback` as an authorized redirect URI. Use the same origin to begin sign-in. Existing password accounts keep their original sign-in method. |
| Mapbox | Set `MAPBOX_TOKEN` to a public token | Enables Mapbox map tiles, walking, cycling, and driving route previews and estimated route durations. The keyless map uses OpenStreetMap tiles and links out to Google Maps directions. |
| Weather | Open-Meteo by default, optional `WEATHER_API_URL` | Current destination conditions display the provider timestamp. Check the provider’s terms and configure a licensed endpoint for applicable commercial deployments. |
| Exchange rates | Frankfurter v2, no key | Displays the reference rate date and supports the currencies in the converter. |
| Email | Set `SMTP_URL` and `MAIL_FROM` | Sends collaboration invitations. When SMTP is unavailable, owners can copy a private, single-use invitation link to send directly. |
| PostgreSQL | Set `DATABASE_URL` | Required when running with `NODE_ENV=production`. The server creates the initial schema at startup. Use the database provider’s TLS connection settings. |

The daily amounts shown in destination cards are **per traveler planning allowances in USD**. The itinerary estimates local costs and includes assumptions about long-distance travel. Hotel booking links open a provider to check current prices and availability. Open-Meteo and Frankfurter display an error when the provider is unavailable.

Images in `public/images/` are generated travel illustrations. They depict recognizable destination scenes and serve as editorial assets. Sample businesses and landmarks are for planning and should be checked before visiting. Traveler reviews are written by signed-in users.

## Deploy on Vercel

Use the Vite preset and connect a dedicated Neon PostgreSQL database. Set `DATABASE_URL`, `APP_URL` to the exact HTTPS public origin, and `JWT_SECRET` to a random server-only value of at least 32 characters. The Vite frontend and Express API run on the same domain. `GEMINI_API_KEY` and Google sign-in are optional; without those credentials, the destination-guide assistant and email sign-in are available.

Public sharing excludes booking references, expenses, journals and alternate plans. Verify registration, trip save and public read-only sharing when changing providers.

## Deploy as a Node container

Deploy the Dockerfile to a Node-compatible container host, or use `npm ci`, `npm run build`, and `npm start` on a Node host. Configure these environment variables on the host:

- `NODE_ENV=production`
- `HOST=0.0.0.0` and the platform’s `PORT`
- `APP_URL` as the public HTTPS origin
- `DATABASE_URL` for the production PostgreSQL database
- `JWT_SECRET` as a strong random secret, at least 32 characters
- `TRUST_PROXY` as the known number of reverse-proxy hops, if applicable

Terminate TLS at the container platform or reverse proxy. The container health check uses `/api/health`. For multiple replicas, use a shared rate-limit store in front of public endpoints and apply infrastructure-level quotas to metered provider calls. Back up PostgreSQL and set your retention policy before accepting production accounts.

## Application behavior

- Trips are private to owners and invited collaborators. Editors can modify the trip, and revision checks surface concurrent changes.
- Owners can generate and revoke read-only share links. Shared records omit the journal and actual spending.
- Favorite destinations are kept locally for guests and can be transferred on email sign-in.
- Journal and budget edits are saved with the itinerary. My Trips separates upcoming and past trips by end date.
- The assistant preserves context while the app is open and can use the open itinerary to propose changes. Use **Edit this day** to apply the changes you want to keep.
- The application uses HTTP-only JWT cookies, Google OAuth with PKCE, input validation, parameterized SQL, request limits, and same-origin browser requests.

## Project layout

- `src/` — React views, reusable UI, map, and curated destination data
- `server/` — Express API, authentication, persistence, and provider integrations
- `public/images/` — destination and hero assets
- `tests/` — API workflow and access-control checks

## Provider documentation

- [Gemini API](https://ai.google.dev/gemini-api/docs/models)
- [Mapbox Directions](https://docs.mapbox.com/api/navigation/directions/)
- [Open-Meteo Weather Forecast API](https://open-meteo.com/en/docs)
- [Frankfurter Exchange Rate API](https://frankfurter.dev/)

## Image generation

The built-in ImageGen tool produced a contact sheet that was cropped into seven JPEGs under `public/images/`. Their filenames are `alps.jpg`, `bali.jpg`, `santorini.jpg`, `interlaken.jpg`, `kyoto.jpg`, `amalfi.jpg`, and `cappadocia.jpg`.

The brief called for premium travel editorial photography on a 3:2 canvas with three equally tall rows. The top row spans the width with an aerial Swiss Alps lake panorama, dark pine forest, mountains, and a chalet village. The middle row contains Bali rice terraces, Santorini’s blue domes, and Lake Brienz. The bottom row contains Kyoto’s historic streets, the Amalfi Coast, and Cappadocia hot air balloons. The images use hard grid edges and contain no text, watermarks, or graphic overlays.

The expandable political atlas bundles [Natural Earth 1:50m Admin 0 country boundaries](https://www.naturalearthdata.com/downloads/50m-cultural-vectors/50m-admin-0-countries-2/) (public domain) with English labels, search and local pins. It does not load a third-party basemap or need a map key. Geometry is generalized and the dataset shows de facto boundaries as cartographic reference, not as an endorsement of territorial claims. The separate itinerary street map can still use the existing Mapbox configuration.
