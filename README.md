# Sales CRM — Resco UI Replacement for ESSENTIAL

Offline-HTML Sales CRM for [Resco Mobile CRM](https://www.resco.net/), built with **standard Dataverse tables only**
(no custom tables, no Dynamics 365 restricted tables such as Lead / Opportunity / Quote / Order).

- **Repository:** [github.com/EduardKesely/essential](https://github.com/EduardKesely/essential)
- **Production project:** ESSENTIAL (`db7abd6f-8573-f111-ab0e-7c1e5236c7c6`)
- **React pilot project:** EssentialREACT (separate Woodford project for testing the React client)

This repository contains **two client implementations** of the same app. Edit locally, then upload to Woodford and publish.

| Folder | Stack | Status |
|---|---|---|
| [`www/`](www/) | Vanilla HTML / CSS / JavaScript | Production reference — deployed to ESSENTIAL |
| [`react-app/`](react-app/) | React 19, TypeScript, Vite | Active development — pilot in EssentialREACT |

The React app targets feature parity with `www/` and adds a **Dashboard** screen with appointment completion metrics. See [`react-app/README.md`](react-app/README.md) for architecture, scripts, and the device checklist. Use [`react-app/PILOT-CUTOVER.md`](react-app/PILOT-CUTOVER.md) before replacing production `www/`.

## Data model (standard tables only)

| Table | Role |
|---|---|
| `account` | B2B client **and pipeline tracker** (stage/value tracked on the account itself) |
| `contact` | People / decision-makers — linked to account via `parentcustomerid` |
| `systemuser` | Record ownership via `ownerid` — each rep owns their portfolio |
| `task`, `email`, `phonecall`, `appointment` | Sales interactions — linked to account via `regardingobjectid`, rolled up into the account timeline |

## Features (both clients)

- **Home** — greeting, today’s visits, KPI strip (pipeline value, active accounts, upcoming visits), quick actions
- **Accounts & contacts** — searchable lists, filters, generic forms with lookups
- **Calendar** — Agenda, Daily, Weekly, and Monthly views over `appointment`
- **Account intelligence** — AI summary on Account forms (Pre-visit brief / Executive summary)
- **Settings** — API key, theme (light/dark), language (`en`, `de`, `es`, `ja`)
- **Sync** — foreground synchronization with native login UI via `MobileCRM.Application.synchronizeOnForeground`

**React-only additions:**

- **Dashboard** (`#/dashboard`) — appointment metrics (completed / open / canceled) with Daily / Weekly / Monthly periods and a trend chart; reachable from the bottom navigation bar
- **Editable appointment status** — complete or cancel visits from the appointment form (`statecode`, `statuscode`, `actualend`)

## Repository layout

### `www/` — vanilla client (no build step)

| File | Purpose |
|---|---|
| `www/index.html` | SPA shell (header, back/new/settings buttons, main container) |
| `www/css/app.css` | Mobile-first styling (light/dark themes) |
| `www/js/i18n.js` | UI strings — English, German, Spanish, Japanese |
| `www/js/settings.js` | User preferences in `localStorage` + file backup (`crm_settings_backup.json`) |
| `www/js/config.js` | Entity registry: list columns, search fields, form layouts, icons, pipeline field map |
| `www/js/data.js` | Data layer: FetchXml, DynamicEntity load/save, timeline, pipeline summary |
| `www/js/ai-summary.js` | AI summary card on Account forms (OpenAI / OpenRouter via native HTTP) |
| `www/js/app.js` | Hash router + Home / List / Form / Calendar / Settings / Upsell screens |
| `www/js/calendar.js` | Calendar views over `appointment` |

Routes: `#/home`, `#/list/{entity}`, `#/form/{entity}/{id}`, `#/calendar/{agenda|day|week|month}/{yyyy-mm-dd}`, `#/settings`, `#/upsell`.

### `react-app/` — React client (build required)

| Path | Purpose |
|---|---|
| `react-app/src/App.tsx` | Shell, routing, and all screens |
| `react-app/src/data.ts` | `MobileCrmAdapter` + `MockDataAdapter` |
| `react-app/src/config.ts` | Entity metadata (same standard tables as `www`) |
| `react-app/src/metrics.ts` | Dashboard appointment metrics and chart paths |
| `react-app/src/ai.ts`, `form.ts`, `calendar.ts`, `format.ts` | Pure helpers |
| `react-app/src/settings.ts`, `i18n.ts` | Settings contract and locales |
| `react-app/dist/www/` | **Deployable output** after `npm run build` |

Routes: same as vanilla, plus `#/dashboard`.

Build output: `index.html`, `assets/app.js`, `assets/app.css`. The host supplies `JSBridge.js` — do not bundle it.

## Settings & localization

Open **Settings** from the gear icon on the Home screen (`#/settings`):

| Setting | Storage | Notes |
|---|---|---|
| AI API Key | `localStorage` (`crm_settings`) + file backup | OpenAI (`sk-…`) or OpenRouter (`sk-or-v1-…`); required for AI summaries |
| Theme | `localStorage` | Light or dark (`data-theme` on `<body>`) |
| Language | `localStorage` | `en`, `de`, `es`, or `ja` |

Both clients share the same storage keys, so settings survive switching between vanilla and React during pilot.

## AI Executive Summary (Account form)

When an API key is saved in Settings, opening an Account shows an **AI summary** card. Data is gathered via FetchXml, then sent through `MobileCRM.Services.HttpWebRequest` (Resco WebViews block outbound `fetch` / XHR). Provider is auto-detected from the key:

| Key format | Provider | Model |
|---|---|---|
| `sk-or-v1-…` | [OpenRouter](https://openrouter.ai/keys) | `openrouter/free` |
| `sk-…` / `sk-proj-…` | [OpenAI](https://platform.openai.com/api-keys) | `gpt-4o-mini` |

Modes: **Pre-visit brief** (actionable prep for the next visit) and **Executive summary** (concise digest). No API key is bundled in source — each user supplies their own.

## Sales Pipeline (standard columns only)

The Sales Pipeline section on the Account form uses standard Dataverse fields — no custom columns:

| Pipeline concept | Dataverse field | Type |
|---|---|---|
| Stage | `accountcategorycode` | Choice (Preferred Customer / Standard) |
| Estimated value | `creditlimit` | Currency |

These fields are already enabled on the project entity.

## Development

### Vanilla client (`www/`)

No install or build. Edit files under `www/` and redeploy directly to Woodford.

### React client (`react-app/`)

```sh
cd react-app
npm install
npm run dev          # browser dev with mock data (no MobileCRM bridge)
npm test             # unit + behavior tests
npm run build        # type-check + production bundle → dist/www/
npm run smoke        # validate dist/www artifact for Resco WebView
npm run check        # test, coverage, build, smoke, lint
```

Open the Vite dev URL in a browser. Without `MobileCRM.bridge`, the app uses in-memory mock data.

## Deploy to Woodford

Uploading files does **not** publish the project. After every upload:

1. Open **Woodford** → your project (ESSENTIAL or EssentialREACT).
2. **Validate + Publish**.
3. On the device: **Sync** the app.

### Vanilla (`www/`)

Upload individual files from `www/` to the project `www\` folder (e.g. via Resco MCP `initFileUpload`, then POST the file to the returned URL).

Home screen item for full UI replacement: `@@UIReplacement;file://index.html` (or project-specific equivalent).

### React (`react-app/dist/www/`)

1. Run `npm run check` (or at minimum `npm run build && npm run smoke`).
2. Upload the **contents** of `dist/www/` so `index.html` sits at the Woodford `www` root:
   - `index.html`
   - `assets/app.js`
   - `assets/app.css`
3. Do **not** upload or replace `JSBridge.js` — the Resco runtime provides it.
4. Configure the home screen to open `file://index.html`.
5. Validate, publish, and sync a test device.

Pilot in **EssentialREACT** before cutover to ESSENTIAL. See [`react-app/PILOT-CUTOVER.md`](react-app/PILOT-CUTOVER.md).

## Publish & test checklist

**Core flows (both clients):**

1. Home → Accounts list → open account → pipeline, contacts, timeline
2. AI summary with a valid API key (both modes)
3. Calendar → Agenda / Daily / Weekly / Monthly; create appointment
4. Settings → theme and language; confirm persistence after restart/sync
5. Sync button on Home → native sync UI and login when required

**React-only:**

6. Bottom nav → **Dashboard** → metrics chart; switch Daily / Weekly / Monthly
7. Open appointment → change status to Completed → save → verify on Dashboard

## Rollback

Keep the previously published Woodford project version and `www/` source. To roll back from the React pilot, restore the legacy `www` package, publish, and sync devices. Settings remain compatible between clients.
