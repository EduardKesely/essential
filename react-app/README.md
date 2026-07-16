# Essential Sales CRM — React client

Mobile-first React/TypeScript replacement for the Essential Resco CRM web resource. The legacy `../www` app remains the behavioral reference and rollback artifact; this project builds independently and does not overwrite it.

## Architecture

- `src/data.ts` — testable adapter boundary. `MobileCrmAdapter` uses FetchXml, DynamicEntity, Reference, Application sync/files, and `MobileCRM.Services.HttpWebRequest`; `MockDataAdapter` supplies browser development data.
- `src/config.ts` — entity list/form/filter/pipeline metadata for standard Dataverse tables.
- `src/App.tsx` — HashRouter shell and feature screens: home, dashboard metrics, generic lists/forms, account intelligence, calendar, settings, and upsell.
- `src/metrics.ts` — appointment completion metrics and SVG trend chart for the Dashboard screen.
- `src/calendar.ts`, `src/ai.ts`, `src/form.ts`, `src/format.ts` — pure range, provider/prompt, validation/filter, and formatting helpers.
- `src/settings.ts`, `src/i18n.ts` — durable settings contract (`crm_settings` plus `crm_settings_backup.json`) and locale fallback.

The application uses only `account`, `contact`, `task`, `phonecall`, `email`, and `appointment`. Routes are hash-based so they work from an offline WebView file.

## Scripts

```sh
npm install
npm run dev
npm test
npm run coverage
npm run build
npm run smoke
npm run lint
npm run check
npm run preview
```

`npm run check` runs behavior tests, coverage, the production build, artifact smoke validation, and linting. `npm run build` type-checks and writes the deployable artifact to `dist/www`. It contains `index.html`, `assets/app.js`, and `assets/app.css`; the generated index loads the host-supplied `./JSBridge.js` before the app bundle.

`npm run smoke` is a dependency-free Node check for the built WebView package. It rejects absolute or remote runtime asset paths, module-only app scripts, non-IIFE or lazy-chunk output, missing build-owned files, and incorrect JSBridge ordering. The application and Vite build target ES2020 syntax for modern Android/iOS WebViews and WebView2.

## Automated testing

The Vitest suite uses behavior assertions and accessible roles, labels, and names rather than snapshots. It covers:

- a realistic MobileCRM global contract for FetchXml, DynamicEntity/Reference CRUD, synchronization, native HTTP, files, and URL opening;
- home KPIs, dashboard metrics (completed/open/canceled + period switching), list search/filter/bulk delete, generic form validation/save, lookup selection, appointment status save, both account AI modes, and all calendar views;
- offline mock startup, large-dataset paging, user-facing query/request failures, and settings recovery from localStorage or the file backup.

Tests restore MobileCRM globals, browser stubs, and fake timers after each case. Native bridge injection, WebView file permissions, device synchronization lifecycle, swipe/touch behavior, safe areas, and provider connectivity still require the device checklist below.

## Browser mock development

Run `npm run dev` and open the Vite URL. When `MobileCRM.bridge` is absent, the app selects the in-memory adapter. Mock CRUD, search, filters, paging, settings backup, synchronization, native HTTP response parsing, and routes remain usable without Dataverse. Browser data resets on refresh. AI calls return a clearly marked mock response and never send a key.

## Woodford deployment

1. Run all checks and `npm run build`.
2. Inspect `dist/www`; copy or zip **its contents** as the Woodford offline HTML web resource.
3. Keep `JSBridge.js` supplied by the Resco runtime; do not bundle a private bridge copy.
4. Import/update the web resource in a test Woodford project and configure it as the app home page.
5. Publish the Woodford project manually, synchronize a test device, then perform the checklist below.

The build does not publish Woodford or deploy to devices automatically.

Use [`PILOT-CUTOVER.md`](PILOT-CUTOVER.md) for acceptance gates, controlled
rollout, and rollback. Pilot in a cloned/separate Woodford project before
replacing the ESSENTIAL `www` root.

## Test and device checklist

- Verify light/dark themes, all four languages, safe areas, keyboard focus, and 320 px layouts.
- Test offline and online list search, chips, load-more, back-state restoration, select mode, and bulk delete.
- Create/update/delete every configured entity; verify required fields, option sets, dates, money, lookups, account/location prefills, and quick-add links.
- Exercise agenda/day/week/month navigation, swipe, Today, appointment open/create, and browser back.
- Confirm home next-visit highlighting, Dashboard metrics chart and period tabs, and manual sync (native login UI via `synchronizeOnForeground`).
- On an existing account, test both AI modes with OpenAI and OpenRouter keys. Confirm traffic uses native `HttpWebRequest`, errors are actionable, copy works, and generated text cannot inject markup.
- Restart and synchronize the app; confirm API key, language, and theme survive via WebView storage/file backup.
- Verify the Resco upsell opens through the native URL API.

## Rollback

Keep the previously published `www` package and Woodford project version. To roll back, restore that package/home-page assignment, publish the prior Woodford version, and synchronize devices. Settings use the same storage key and remain compatible. Do not delete the legacy source until device acceptance is complete.
