/* =========================================================================
 * Sales CRM — Settings module
 * Persists user preferences in localStorage under key "crm_settings".
 * Shape: { apiKey: "", theme: "light"|"dark", lang: "en"|"de"|"es"|"ja" }
 * Applies the selected theme to <body data-theme="..."> on load and change.
 * ========================================================================= */
var AppSettings = (function () {
	"use strict";

	var STORAGE_KEY = "crm_settings";

	var DEFAULTS = { apiKey: "", theme: "light", lang: "en" };

	function load() {
		try {
			var raw = localStorage.getItem(STORAGE_KEY);
			if (raw) {
				var parsed = JSON.parse(raw);
				return {
					apiKey: typeof parsed.apiKey === "string" ? parsed.apiKey : DEFAULTS.apiKey,
					theme: parsed.theme === "dark" ? "dark" : "light",
					lang: ["en", "de", "es", "ja"].indexOf(parsed.lang) >= 0 ? parsed.lang : DEFAULTS.lang
				};
			}
		} catch (e) { /* ignore malformed JSON */ }
		return { apiKey: DEFAULTS.apiKey, theme: DEFAULTS.theme, lang: DEFAULTS.lang };
	}

	function save(prefs) {
		try { localStorage.setItem(STORAGE_KEY, JSON.stringify(prefs)); } catch (e) { /* quota exceeded / private mode */ }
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
	}

	return { get: get, set: set, init: init };
})();
