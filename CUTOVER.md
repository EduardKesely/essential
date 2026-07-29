# Production cutover runbook

This repository ships a single React client. Deploy only a verified `dist/www`
artifact to **essential_new** (`26cb9520-6686-f111-ab0f-6045bde0b769`). File
upload alone is not publication — Validate + Publish and device synchronization
remain explicit Woodford operations.

## Release candidate

1. From the repository root, run `npm ci` and `npm run check`.
2. Treat `dist/www` as the complete release candidate. Upload its contents so
   `index.html` is at the Woodford `www` root; do not wrap it in another folder.
3. Keep `JSBridge.js` host-supplied. The generated index intentionally loads it
   before the classic IIFE application bundle.
4. Record the Git revision, build date, tester, Woodford project ID, and
   app versions in the cutover evidence.

## Acceptance gates

- Android or iOS: cold offline launch, list/form CRUD, lookups, calendar swipe,
  foreground sync, customization update, and settings recovery.
- Windows WebView2: the same core workflows plus keyboard navigation and focus.
- Data: a large account/activity dataset, date and money values, lookup shapes,
  failed bridge calls, and a sync performed after offline edits.
- Appointments: saving with `scheduledstart` after `scheduledend` is blocked in
  the form before any sync upload.
- AI: both Pre-visit brief and Executive summary with OpenAI and OpenRouter,
  including invalid-key, provider, and offline errors.
- Persistence: API key, locale, and theme survive app restart, sync, and a
  customization update.
- UX: safe areas, 320 px width, dark mode, all supported locales, and no blocked
  critical workflow.
- Settings → Open Setup reveals the native Setup screen (UI Replacement is
  hidden first when required).

Record each result as pass/fail with device, app/WebView version, tester, date,
and a link to logs or screenshots. A failed critical workflow blocks rollout.

## Cutover

1. Export or otherwise retain the currently published ESSENTIAL Woodford
   project/version. Optionally tag the Git revision that produced the candidate.
2. Upload the verified `dist/www` files to **essential_new** (`index.html`,
   `assets/app.js`, `assets/app.css` only).
3. Ensure Home is `@@UIReplacement;file://index.html` (preferred). A fallback
   entry at `file://FieldSales/index.html` also loads the same root React
   assets. Do not delete host/platform files such as `JSBridge.js`.
4. Validate the project in Woodford, resolve validation errors, and publish.
5. Synchronize a controlled pilot ring first. Verify startup, one read/write
   workflow, foreground sync, and settings persistence.
6. Expand rollout only after the pilot ring is healthy.

## Rollback

1. Stop rollout and restore the previous published Woodford project/version, or
   re-upload the last known-good `dist/www` artifact from a Git tag/release.
2. Validate + Publish the restored version.
3. Synchronize the pilot ring and verify startup, CRUD, and sync.
4. Preserve logs and the failed candidate for diagnosis.

Settings intentionally use the `crm_settings` local-storage key and
`crm_settings_backup.json`, so rollback does not require deleting user settings.
The pre-React vanilla client remains recoverable from Git history if an older
artifact must be rebuilt.
