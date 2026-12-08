<div align="center">
  <img src="public/tripgenius-logo.svg" width="84" height="84" alt="TripGenius AI logo">

  <h1>TripGenius AI</h1>

  <p><strong>Plan multi-city trips, split expenses, and take your itinerary offline.</strong></p>

  <p>
    <a href="https://tripgenius-planner.vercel.app/"><img src="https://img.shields.io/badge/Live%20Demo-Vercel-111111?style=for-the-badge&amp;logo=vercel&amp;logoColor=white" alt="Open the live Vercel demo"></a>
    <img src="https://img.shields.io/badge/Frontend-React%20%2B%20Vite-0B748C?style=for-the-badge&amp;logo=react&amp;logoColor=white" alt="Frontend: React and Vite">
    <img src="https://img.shields.io/badge/API-Express-E06830?style=for-the-badge&amp;logo=express&amp;logoColor=white" alt="API: Express">
    <img src="https://img.shields.io/badge/Database-Neon%20PostgreSQL-37658B?style=for-the-badge&amp;logo=postgresql&amp;logoColor=white" alt="Database: Neon PostgreSQL">
    <img src="https://img.shields.io/badge/Maps-Leaflet-257160?style=for-the-badge&amp;logo=leaflet&amp;logoColor=white" alt="Maps: Leaflet">
  </p>
</div>

---

## 📌 Overview

TripGenius AI is a full-stack travel planner that keeps routes, bookings, and budgets in one place. Start with one of six curated destinations or build a multi-city route. Compare two plans before booking, then save the itinerary or download it for offline use.

**[Open the live deployment](https://tripgenius-planner.vercel.app/)**

Email sign-up, sign-in, and saving and reopening trips were verified on Vercel. The hosted assistant uses the built-in destination guide. Gemini and Google sign-in are optional and are not enabled on the live demo.

## ✨ Key features

- 🗺️ **Interactive world atlas:** Search countries, zoom into a political map with country names, and open destination pins without loading third-party map tiles.
- 🛫 **Multi-city planning:** Set nights per city, enter transfer estimates, and plan against a shared budget.
- ⚖️ **Side-by-side comparison:** Compare trips by estimated cost, travel time, and full days at your destinations.
- 🧳 **Bookings and backup plans:** Attach confirmations to itinerary days and keep alternate activities private.
- 💸 **Group expense splitting:** Record who paid, split costs among selected travelers, and see suggested settlements.
- 📥 **Offline itinerary:** Download a self-contained HTML copy. Booking references stay out unless you opt in.
- 🔒 **Saved trips and sharing:** Sign in with email, invite collaborators, or create a revocable read-only link.

## 🧰 Tech stack

| Layer | Tools |
| --- | --- |
| Interface | React, Vite, Tailwind CSS, Framer Motion, Recharts |
| Maps | Leaflet, bundled Natural Earth boundaries, optional Mapbox routing |
| Server | Node.js, Express, Zod |
| Database | Neon PostgreSQL on Vercel, SQLite for local development |
| Hosting | Vercel |

## 🚀 Run locally

Use Node.js 22.13 or newer (Node.js 24 LTS recommended for local development). On Windows, the included **Start TripGenius.cmd** installs dependencies on the first run. You can also run these commands from this directory:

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

## 🔌 Optional integrations

Copy `.env.example` to `.env` and fill in the providers you want to enable. Restart the app after changing configuration.

| Integration | Setup | Behavior |
| --- | --- | --- |
| Gemini | Add `GEMINI_API_KEY` and optionally `GEMINI_MODEL` | Generates day-by-day plans and powers the contextual travel assistant. With no key, the app labels the destination-guide planner and assistant. |
| Google sign-in | Set `GOOGLE_CLIENT_ID` and `GOOGLE_CLIENT_SECRET` | Create a Web application client and register `APP_URL/api/auth/google/callback` as an authorized redirect URI. Use the same origin to begin sign-in. Existing password accounts keep their original sign-in method. |
| Mapbox | Set `MAPBOX_TOKEN` to a public token | Enables Mapbox map tiles, walking, cycling, and driving route previews and estimated route durations. The separate itinerary map falls back to OpenStreetMap tiles without a key. The world atlas uses bundled data instead. |
| Weather | Open-Meteo by default, optional `WEATHER_API_URL` | Current destination conditions display the provider timestamp. Check the provider’s terms and configure a licensed endpoint for applicable commercial deployments. |
| Exchange rates | Frankfurter v2, no key | Displays the reference rate date and supports the currencies in the converter. |
| Email | Set `SMTP_URL` and `MAIL_FROM` | Sends collaboration invitations. When SMTP is unavailable, owners can copy a private, single-use invitation link to send directly. |
| PostgreSQL | Set `DATABASE_URL` | Required when running with `NODE_ENV=production`. The server creates the initial schema at startup. Use the database provider’s TLS connection settings. |

The daily amounts shown in destination cards are **per traveler planning allowances in USD**. The itinerary estimates local costs and includes assumptions about long-distance travel. Hotel booking links open a provider to check current prices and availability. Open-Meteo and Frankfurter display an error when the provider is unavailable.

Images in `public/images/` are generated travel illustrations. They depict recognizable destination scenes and serve as editorial assets. Sample businesses and landmarks are for planning and should be checked before visiting. Traveler reviews are written by signed-in users.

## ▲ Deploy on Vercel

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

## 🔐 Privacy and sharing

- Trips are private to owners and invited collaborators. Editors can modify the trip, and revision checks surface concurrent changes.
- Owners can generate and revoke read-only share links. Shared records omit the journal and actual spending.
- Favorite destinations are kept locally for guests and can be transferred on email sign-in.
- Journal and budget edits are saved with the itinerary. My Trips separates upcoming and past trips by end date.
- The assistant preserves context while the app is open and can use the open itinerary to propose changes. Use **Edit this day** to apply the changes you want to keep.
- Email sign-in uses HTTP-only session cookies with hashed tokens stored in the database. Optional Google sign-in uses OAuth with PKCE. The API uses input validation, parameterized SQL, request limits, and same-origin checks.

## 📁 Project layout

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
