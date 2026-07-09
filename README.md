# Sales CRM — Resco UI Replacement for ESSENTIAL

Offline-HTML Sales CRM app for Resco Mobile CRM, built with **standard Dataverse tables only**
(no custom tables, no Dynamics 365 restricted tables such as Lead / Opportunity / Quote / Order).

- **Repository:** [github.com/EduardKesely/essential](https://github.com/EduardKesely/essential)
- **Project:** ESSENTIAL (`db7abd6f-8573-f111-ab0e-7c1e5236c7c6`)
- **Deployed to:** project `www\` folder in Dataverse (via Resco MCP)
- **Local source:** `www/` in this repository — always edit locally, then re-upload.

## Data model (standard tables only)

| Table | Role |
|---|---|
| `account` | B2B client **and pipeline tracker** (stage/value tracked on the account itself) |
| `contact` | People / decision-makers — linked to account via `parentcustomerid` |
| `systemuser` | Record ownership via `ownerid` — each rep owns their portfolio |
| `task`, `email`, `phonecall`, `appointment` | Sales interactions — linked to account via `regardingobjectid`, rolled up into the account timeline |

## App structure

| File | Purpose |
|---|---|
| `www/index.html` | SPA shell (header, back/new/settings buttons, main container) |
| `www/css/app.css` | Mobile-first styling (light/dark themes) |
| `www/js/i18n.js` | UI strings — English, German, Spanish, Japanese |
| `www/js/settings.js` | User preferences in `localStorage` (API key, theme, language) |
| `www/js/config.js` | Entity registry: list columns, search fields, form layouts, icons, pipeline field map |
| `www/js/data.js` | Data layer: FetchXml lists (search + paging), DynamicEntity load/save, timeline union, pipeline summary |
| `www/js/ai-summary.js` | AI Executive Summary card on Account forms (OpenRouter via native HTTP) |
| `www/js/app.js` | Hash router + Home / List / Form / Calendar / Settings / Upsell screens |
| `www/js/calendar.js` | Calendar: Agenda, Daily, Weekly, Monthly views over `appointment` |

Navigation: **Home tile → custom list → tap record → custom form.**
Account form additionally shows an **AI Executive Summary** (when configured), Sales Pipeline section,
related Contacts, and the Activity Timeline
(tasks + calls + emails + appointments regarding that account, newest first).

Routes: `#/home`, `#/list/{entity}`, `#/form/{entity}/{id}`, `#/calendar/{agenda|day|week|month}/{yyyy-mm-dd}`, `#/settings`, `#/upsell`.

## Settings & localization

Open **Settings** from the gear icon on the Home screen (`#/settings`):

| Setting | Storage | Notes |
|---|---|---|
| AI API Key | `localStorage` (`crm_settings`) | OpenAI key (`sk-…`) or OpenRouter key (`sk-or-v1-…`); required for AI summaries |
| Theme | `localStorage` | Light or dark (`data-theme` on `<body>`) |
| Language | `localStorage` | `en`, `de`, `es`, or `ja` |

## AI Executive Summary (Account form)

When an API key is saved in Settings, opening an Account shows an **AI Executive Summary**
card at the top of the form. The module gathers account, contact, and activity data via FetchXml,
then calls the provider's Chat Completions API through `MobileCRM.Services.HttpWebRequest`
(Resco WebViews block outbound `fetch`/`XHR`). The provider is auto-detected from the key format:

| Key format | Provider | Model used |
|---|---|---|
| `sk-or-v1-…` | [OpenRouter](https://openrouter.ai/keys) | `openrouter/free` (zero-data-retention routing) |
| `sk-…` / `sk-proj-…` | [OpenAI](https://platform.openai.com/api-keys) | `gpt-4o-mini` |

1. Create a key with either provider (link above).
2. In the app: **Home → Settings → AI API Key** → paste the key → Save.
3. Open any Account — the summary card loads automatically.

No API key is bundled in source code; each user supplies their own.

## Sales Pipeline fields (standard columns only)

The Sales Pipeline section on the Account form uses standard Dataverse fields only —
no custom columns are required or created:

| Pipeline concept | Dataverse field | Type |
|---|---|---|
| Stage | `accountcategorycode` | Choice (repurposed as stage bucket: Preferred Customer / Standard) |
| Estimated value | `creditlimit` | Currency |

These fields are already enabled on the project entity, so the pipeline section works immediately
with no manual setup in the Power Apps maker portal or Woodford.

## Publish & test checklist

1. Open **Woodford** → project **ESSENTIAL**.
2. (Optional, full UI replacement) In project **Settings**, set the Home screen /
   startup to open the offline HTML instead of the native home. The home screen
   currently contains a single item: `@@Sales CRM;file://index.html`.
3. **Validate + Publish** the project.
4. On the device: **Sync** → tap **Sales CRM** on the home screen.
5. Smoke test: Accounts list → open account → AI summary (if key set), pipeline section, contacts, timeline;
   Calendar → switch Agenda/Daily/Weekly/Monthly; create a new Task and Appointment;
   Settings → switch theme/language and confirm UI updates.

## Redeploying changes

Files are plain JS/HTML/CSS (no build step). To redeploy a file, use the Resco MCP
`initFileUpload` tool (returns a temporary upload URL) and POST the local file to it,
or `writeProjectFile` for small text files. Then publish the project in Woodford.
