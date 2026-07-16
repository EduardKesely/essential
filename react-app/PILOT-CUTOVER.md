# React pilot and cutover runbook

The React client must be piloted in a separate Woodford project (or a clone of
ESSENTIAL). Do not replace the production `www` files before every acceptance
gate below has evidence and an owner.

## Release candidate

1. From `react-app`, run `npm ci` and `npm run check`.
2. Treat `dist/www` as the complete release candidate. Upload its contents so
   `index.html` is at the Woodford `www` root; do not wrap it in another folder.
3. Keep `JSBridge.js` host-supplied. The generated index intentionally loads it
   before the classic IIFE application bundle.
4. Record the Git revision, build date, tester, Woodford pilot project ID, and
   app versions in the pilot evidence.

## Acceptance gates

- Android or iOS: cold offline launch, list/form CRUD, lookups, calendar swipe,
  foreground sync, customization update, and settings recovery.
- Windows WebView2: the same core workflows plus keyboard navigation and focus.
- Data: a large account/activity dataset, date and money values, lookup shapes,
  failed bridge calls, and a sync performed after offline edits.
- AI: both Pre-visit brief and Executive summary with OpenAI and OpenRouter,
  including invalid-key, provider, and offline errors.
- Persistence: API key, locale, and theme survive app restart, sync, and a
  customization update.
- UX: safe areas, 320 px width, dark mode, all supported locales, and no blocked
  critical workflow.

Record each result as pass/fail with device, app/WebView version, tester, date,
and a link to logs or screenshots. A failed critical workflow blocks cutover.

## Cutover

1. Export or otherwise retain the currently published ESSENTIAL Woodford
   project/version and the legacy `../www` source.
2. Upload the verified `dist/www` files to ESSENTIAL.
3. Validate the project in Woodford, resolve validation errors, and publish.
4. Synchronize a controlled pilot ring first. Verify startup, one read/write
   workflow, foreground sync, and settings persistence.
5. Expand rollout only after the pilot ring is healthy.

File upload alone is not publication. Validate + Publish and device
synchronization remain explicit Woodford operations.

## Rollback

1. Stop rollout and restore the previous published Woodford project/version or
   re-upload the legacy `../www` artifact.
2. Validate + Publish the restored version.
3. Synchronize the pilot ring and verify startup, CRUD, and sync.
4. Preserve logs and the failed React candidate for diagnosis.

The two clients intentionally share the `crm_settings` local-storage key and
`crm_settings_backup.json`, so rollback does not require deleting user settings.
