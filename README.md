# Essential Sales CRM

Offline-HTML Sales CRM for [Resco Mobile CRM](https://www.resco.net/), built with **standard Dataverse tables only**
(no custom tables, no Dynamics 365 restricted tables such as Lead / Opportunity / Quote / Order).

- **Repository:** [github.com/EduardKesely/essential](https://github.com/EduardKesely/essential)
- **Active Woodford project:** essential_new (`26cb9520-6686-f111-ab0f-6045bde0b769`)
- **Legacy reference project:** ESSENTIAL (`db7abd6f-8573-f111-ab0e-7c1e5236c7c6`) — not the active deploy target
- **Stack:** React 19, TypeScript, Vite (classic IIFE bundle for Resco WebViews)

## Features

- **Home** — greeting, today’s visits, KPI strip (pipeline value, active accounts, upcoming visits), quick actions
- **Dashboard** (`#/dashboard`) — appointment metrics (completed / open / canceled) with Daily / Weekly / Monthly periods and a trend chart
- **Accounts & contacts** — searchable lists, filters, generic forms with lookups
- **Calendar** — Agenda, Daily, Weekly, and Monthly views over `appointment`
- **Account intelligence** — AI summary on Account forms (Pre-visit brief / Executive summary)
- **Editable appointment status** — complete or cancel visits from the appointment form (`statecode`, `statuscode`, `actualend`)
- **Settings** — API key, theme (light/dark), language (`en`, `de`, `es`, `ja`), Open Setup for app/organization switch
- **Sync** — foreground synchronization with native login UI via `MobileCRM.Application.synchronizeOnForeground`

## Data model (standard tables only)

| Table | Role |
|---|---|
| `account` | B2B client **and pipeline tracker** (stage/value tracked on the account itself) |
| `contact` | People / decision-makers — linked to account via `parentcustomerid` |
| `systemuser` | Record ownership via `ownerid` — each rep owns their portfolio |
| `task`, `email`, `phonecall`, `appointment` | Sales interactions — linked to account via `regardingobjectid`, rolled up into the account timeline |

## Repository layout

| Path | Purpose |
|---|---|
| `src/App.tsx` | Shell, routing, and all screens |
| `src/data.ts` | `MobileCrmAdapter` + `MockDataAdapter` |
| `src/config.ts` | Entity metadata for standard Dataverse tables |
| `src/metrics.ts` | Dashboard appointment metrics and chart paths |
| `src/ai.ts`, `form.ts`, `calendar.ts`, `format.ts` | Pure helpers |
| `src/settings.ts`, `i18n.ts` | Settings contract and locales |
| `scripts/smoke-build.mjs` | Resco WebView artifact validation |
| `dist/www/` | **Deployable output** after `npm run build` (gitignored) |

Routes: `#/home`, `#/dashboard`, `#/list/{entity}`, `#/form/{entity}/{id}`, `#/calendar/{agenda|day|week|month}/{yyyy-mm-dd}`, `#/settings`, `#/upsell`.

Build output: `index.html`, `assets/app.js`, `assets/app.css`. The host supplies `JSBridge.js` — do not bundle it.

## Settings & localization

Open **Settings** from the gear icon on the Home screen (`#/settings`):

| Setting | Storage | Notes |
|---|---|---|
| AI API Key | `localStorage` (`crm_settings`) + file backup | OpenAI (`sk-…`) or OpenRouter (`sk-or-v1-…`); required for AI summaries |
| Theme | `localStorage` | Light or dark (`data-theme` on `<body>`) |
| Language | `localStorage` | `en`, `de`, `es`, or `ja` |

## AI Executive Summary (Account form)

When an API key is saved in Settings, opening an Account shows an **AI summary** card. Data is gathered via FetchXml, then sent through `MobileCRM.Services.HttpWebRequest` (Resco WebViews block outbound `fetch` / XHR). Provider is auto-detected from the key:

| Key format | Provider | Model |
|---|---|---|
| `sk-or-v1-…` | [OpenRouter](https://openrouter.ai/keys) | `openrouter/free` |
| `sk-…` / `sk-proj-…` | [OpenAI](https://platform.openai.com/api-keys) | `gpt-4o-mini` |

Modes: **Pre-visit brief** (actionable prep for the next visit) and **Executive summary** (concise digest). No API key is bundled in source — each user supplies their own.

## Sales Pipeline (standard columns only)

| Pipeline concept | Dataverse field | Type |
|---|---|---|
| Stage | `accountcategorycode` | Choice (Preferred Customer / Standard) |
| Estimated value | `creditlimit` | Currency |

## Development

```sh
npm install
npm run dev          # browser dev with mock data (no MobileCRM bridge)
npm test             # unit + behavior tests
npm run build        # type-check + production bundle → dist/www/
npm run smoke        # validate dist/www artifact for Resco WebView
npm run check        # test, coverage, build, smoke, lint
```

Open the Vite URL in a browser. Without `MobileCRM.bridge`, the app uses in-memory mock data.

## Deploy to Woodford

Uploading files does **not** publish the project. After every upload:

1. Run `npm run check` (or at minimum `npm run build && npm run smoke`).
2. Upload the **contents** of `dist/www/` so `index.html` sits at the Woodford `www` root:
   - `index.html`
   - `assets/app.js`
   - `assets/app.css`
3. Do **not** upload or replace `JSBridge.js` — the Resco runtime provides it.
4. Home screen item: `@@UIReplacement;file://index.html`.
5. In Woodford: **Validate + Publish**.
6. On the device: **Sync** the app.

See [`CUTOVER.md`](CUTOVER.md) for production cutover, acceptance gates, and rollback.

## Publish & test checklist

1. Home → Accounts list → open account → pipeline, contacts, timeline
2. AI summary with a valid API key (both modes)
3. Calendar → Agenda / Daily / Weekly / Monthly; create appointment
4. Appointment form rejects end time before start time
5. Settings → theme and language; confirm persistence after restart/sync
6. Sync button on Home → native sync UI and login when required
7. Bottom nav → **Dashboard** → metrics chart; switch Daily / Weekly / Monthly
8. Open appointment → change status to Completed → save → verify on Dashboard

## Rollback

Restore the previously published Woodford project version (or re-upload a tagged Git release artifact from `dist/www`), Validate + Publish, and synchronize devices. Settings use `crm_settings` / `crm_settings_backup.json` and survive client rebuilds. The previous vanilla client is recoverable from Git history if needed.
