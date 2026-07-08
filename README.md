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
| AI API Key | `localStorage` (`crm_settings`) | OpenRouter key (`sk-or-v1-…`); required for AI summaries |
| Theme | `localStorage` | Light or dark (`data-theme` on `<body>`) |
| Language | `localStorage` | `en`, `de`, `es`, or `ja` |

## AI Executive Summary (Account form)

When an OpenRouter API key is saved in Settings, opening an Account shows an **AI Executive Summary**
card at the top of the form. The module gathers account, contact, and activity data via FetchXml,
then calls OpenRouter's Chat Completions API through `MobileCRM.Services.HttpWebRequest`
(Resco WebViews block outbound `fetch`/`XHR`).

1. Create a key at [openrouter.ai/keys](https://openrouter.ai/keys).
2. In the app: **Home → Settings → AI API Key** → paste the key → Save.
3. Open any Account — the summary card loads automatically (uses the `openrouter/free` model with zero-data-retention routing).

No API key is bundled in source code; each user supplies their own.
## Custom pipeline columns to create on Account (manual, one-time)

The Resco MCP cannot create Dataverse columns. Create these in the
**Power Apps maker portal → Tables → Account → Columns**:

| Display name | Logical name | Type | Details |
|---|---|---|---|
| Sales Stage | `new_salesstage` | Choice (local) | 100000000 Prospecting, 100000001 Qualification, 100000002 Proposal, 100000003 Negotiation, 100000004 Closed Won, 100000005 Closed Lost |
| Estimated Value | `new_estimatedvalue` | Currency | precision 2 |
| Expected Close Date | `new_expectedclosedate` | Date only | |
| Probability | `new_closeprobability` | Whole number | min 0, max 100 |
| Next Step | `new_nextstep` | Single line of text | max length 200 |

> If your publisher prefix is not `new_`, adjust the logical names in
> `www/js/config.js` (`pipeline.custom`).

After creating the columns:

1. Enable them in the Resco project (Woodford → Entities → Account, or via MCP
   `patchEntityConfig` with `fields.enable`).
2. In `www/js/config.js` set `pipeline.useCustom = true`.
3. Re-upload `config.js` and publish.

**Until then** the app falls back to standard fields so it works immediately:
`accountcategorycode` (stage bucket), `creditlimit` (estimated value), `industrycode`.
These fallback fields have already been enabled on the project entity.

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
