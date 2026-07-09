/* =========================================================================
 * Sales CRM — Settings module
 * Persists user preferences in localStorage under key "crm_settings".
 * Shape: { apiKey: "", theme: "light"|"dark", lang: "en"|"de"|"es"|"ja" }
 * Applies the selected theme to <body data-theme="..."> on load and change.
 *
 * Durability note: localStorage here belongs to the app's WebView storage
 * partition, NOT to the "WWW/" offline-HTML folder that gets replaced on
 * every sync/publish. A normal Sync only re-downloads WWW.zip/Customization
 * — it does not touch WebView storage, so settings (including the API key)
 * survive syncing and republishing normally.
 * As an extra safety net (in case a device ever clears WebView storage), the
 * settings are also mirrored to a durable file in the app's local data via
 * MobileCRM.Application.writeFile/readFile, which lives outside "WWW/" and
 * is restored automatically if localStorage ever comes back empty.
 * ========================================================================= */
var AppSettings = (function () {
	"use strict";

	var STORAGE_KEY = "crm_settings";
	var BACKUP_FILE = "crm_settings_backup.json";

	var DEFAULTS = { apiKey: "", theme: "light", lang: "en" };

	function sanitize(parsed) {
		return {
			apiKey: typeof parsed.apiKey === "string" ? parsed.apiKey : DEFAULTS.apiKey,
			theme: parsed.theme === "dark" ? "dark" : "light",
			lang: ["en", "de", "es", "ja"].indexOf(parsed.lang) >= 0 ? parsed.lang : DEFAULTS.lang
		};
	}

	function load() {
		try {
			var raw = localStorage.getItem(STORAGE_KEY);
			if (raw) { return sanitize(JSON.parse(raw)); }
		} catch (e) { /* ignore malformed JSON */ }
		return { apiKey: DEFAULTS.apiKey, theme: DEFAULTS.theme, lang: DEFAULTS.lang };
	}

	function save(prefs) {
		try { localStorage.setItem(STORAGE_KEY, JSON.stringify(prefs)); } catch (e) { /* quota exceeded / private mode */ }
		backupToFile(prefs);
	}

	/* Best-effort durable mirror. Fire-and-forget: never blocks the UI and
	 * silently no-ops outside the Resco bridge (e.g. desktop preview). */
	function backupToFile(prefs) {
		if (typeof MobileCRM === "undefined" || !MobileCRM.Application || typeof MobileCRM.Application.writeFile !== "function") { return; }
		try {
			MobileCRM.Application.writeFile(BACKUP_FILE, JSON.stringify(prefs), false, function () {}, function () {}, null);
		} catch (e) { /* ignore — this is a best-effort safety net, not the source of truth */ }
	}

	/* If localStorage ever comes back empty (e.g. WebView storage was wiped)
	 * but a durable backup exists, restore it into localStorage. */
	function restoreFromFileIfNeeded() {
		if (typeof MobileCRM === "undefined" || !MobileCRM.Application || typeof MobileCRM.Application.readFile !== "function") { return; }
		try {
			var raw = localStorage.getItem(STORAGE_KEY);
			if (raw) { return; } // localStorage already has data — nothing to restore
			MobileCRM.Application.readFile(BACKUP_FILE, function (text) {
				try {
					var prefs = sanitize(JSON.parse(text));
					localStorage.setItem(STORAGE_KEY, JSON.stringify(prefs));
					applyTheme(prefs.theme);
					if (typeof I18N !== "undefined") { I18N.setLocale(prefs.lang); }
				} catch (e) { /* corrupt backup — ignore */ }
			}, function () { /* no backup file yet — normal on first run */ }, null);
		} catch (e) { /* ignore */ }
	}

	function applyTheme(theme) {
		document.body.setAttribute("data-theme", theme === "dark" ? "dark" : "light");
	}

	/* public API */
	function get() { return load(); }

	function set(patch) {
		var current = load();
		var next = {
			apiKey: patch.apiKey !== undefined ? patch.apiKey : current.apiKey,
			theme: patch.theme !== undefined ? patch.theme : current.theme,
			lang: patch.lang !== undefined ? patch.lang : current.lang
		};
		save(next);
		applyTheme(next.theme);
		if (typeof I18N !== "undefined") { I18N.setLocale(next.lang); }
		return next;
	}

	/* call once on DOMContentLoaded */
	function init() {
		var prefs = load();
		applyTheme(prefs.theme);
		if (typeof I18N !== "undefined") { I18N.setLocale(prefs.lang); }
		restoreFromFileIfNeeded();
	}

	return { get: get, set: set, init: init };
})();
