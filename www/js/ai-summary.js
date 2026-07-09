/* =========================================================================
 * Sales CRM UI Replacement — AI Account Summary
 * Renders an "AI Executive Summary" card at the top of the Account form.
 *
 * Standard Dataverse tables ONLY (account, contact, task, phonecall,
 * email, appointment, systemuser). No opportunity/quote/incident/order.
 *
 * Data is gathered via DataService.fetchList (FetchXml) and sent to either
 * OpenAI's or OpenRouter's Chat Completions API (auto-detected from the key
 * format) through MobileCRM.Services.HttpWebRequest — the native HTTP path,
 * because Resco WebViews block outbound XHR/fetch.
 *   HttpWebRequest: https://github.com/Resconet/JSBridge/wiki/MobileCRM.Services.HttpWebRequest
 *   OpenAI API:     https://platform.openai.com/docs/api-reference/chat
 *   OpenRouter API: https://openrouter.ai/docs/api-reference/chat-completion
 *   Free router:    https://openrouter.ai/openrouter/free
 * ========================================================================= */
var AISummary = (function () {
	"use strict";

	/* ── Config ─────────────────────────────────────────────────────────
	 * API key is set per user in Settings (AppSettings.apiKey). The provider
	 * is auto-detected from the key format:
	 *   "sk-or-v1-…"           → OpenRouter (openrouter/free model)
	 *   "sk-…" / "sk-proj-…"   → OpenAI directly (gpt-4o-mini model)
	 * Zero-Data-Retention is enforced per request on OpenRouter so CRM data
	 * is never stored/trained on. Web search is disabled on the free tier.
	 * ------------------------------------------------------------------- */
	var OPENROUTER_MODEL  = "openrouter/free";
	var OPENAI_MODEL       = "gpt-4o-mini";
	var ENABLE_ZDR         = true;             /* OpenRouter only: route to zero-data-retention endpoints */
	var ENABLE_WEB_SEARCH  = false;            /* free tier: no "Latest Account News" */
	var APP_LABEL = "Essential";
	var PROJECT_LABEL = "Sales CRM";
	/* optional attribution headers shown in OpenRouter dashboards */
	var OR_REFERER = "https://www.resco.net/";
	var OR_TITLE   = "Resco Essential Sales CRM";

	/* ── Provider detection ──────────────────────────────────────────────
	 * OpenRouter keys always start with "sk-or-v1-". OpenAI keys start with
	 * "sk-" (legacy) or "sk-proj-" (project-scoped) but never "sk-or-v1-".
	 * ------------------------------------------------------------------- */
	function providerOf(key) {
		if (/^sk-or-v1-/.test(key)) { return "openrouter"; }
		if (/^sk-/.test(key)) { return "openai"; }
		return null;
	}

	/* ── tiny DOM/format helpers (module-local) ─────────────────────────── */
	function el(html) {
		var t = document.createElement("div");
		t.innerHTML = html;
		return t.firstElementChild;
	}
	function esc(s) {
		return String(s === null || s === undefined ? "" : s)
			.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
	}
	function sanitizeKey(s) {
		/* Strip every character that is not printable ASCII (0x21–0x7E).
		 * Non-ASCII chars in a Bearer token cause some native HTTP stacks to
		 * silently drop the Authorization header → 401 "missing auth header". */
		return String(s || "").replace(/[^\x21-\x7E]/g, "").trim();
	}
	function getKey() {
		return (typeof AppSettings !== "undefined") ? sanitizeKey(AppSettings.get().apiKey) : "";
	}

	function prop(entity, name) {
		if (!entity) { return null; }
		var v = entity.properties ? entity.properties[name] : entity[name];
		if (v == null) { return null; }
		if (typeof v === "object" && v.primaryName != null) { return v.primaryName; }
		if (typeof v === "object" && v.value != null) { return v.value; }
		if (typeof v === "object" && v.Value != null) { return v.Value; }
		return v;
	}
	function rawCode(entity, name) {
		if (!entity) { return null; }
		var v = entity.properties ? entity.properties[name] : entity[name];
		if (v == null) { return null; }
		if (typeof v === "object" && v.value != null) { return v.value; }
		if (typeof v === "object" && v.Value != null) { return v.Value; }
		return v;
	}
	function parseMoney(val) {
		if (val == null || val === "") { return NaN; }
		if (typeof val === "object" && val.value != null) { val = val.value; }
		if (typeof val === "object" && val.Value != null) { val = val.Value; }
		var n = parseFloat(val);
		return isNaN(n) ? NaN : n;
	}
	function fmtMoney(val) {
		var n = parseMoney(val);
		if (isNaN(n)) { return "N/A"; }
		return n.toLocaleString(undefined, { maximumFractionDigits: 0 });
	}
	function fmtDate(val) {
		if (!val) { return ""; }
		var d = new Date(val);
		if (isNaN(d.getTime())) { return String(val); }
		return d.toLocaleDateString(undefined, { year: "numeric", month: "short", day: "numeric" });
	}
	function clip(s, n) {
		s = String(s || "").replace(/\s+/g, " ").trim();
		return s.length <= n ? s : s.substring(0, n) + "\u2026";
	}
	function directionLabel(v) {
		if (v === true || v === 1 || v === "1") { return "outbound"; }
		if (v === false || v === 0 || v === "0") { return "inbound"; }
		return "";
	}

	var ACTIVITY_STATE = { 0: "Open", 1: "Completed", 2: "Canceled", 3: "Scheduled" };

	/* ── Data gathering (standard tables only) ──────────────────────────── */
	var STEP_KEYS = ["account", "contacts", "tasks", "phonecalls", "emails", "appointments"];

	function gather(accountId, markStep, done, fail) {
		var d = {};
		var todo = 6, finished = 0;
		function finish() { finished++; if (finished === todo) { done(d); } }
		function run(key, entity, opts, assign) {
			markStep(key, "active");
			DataService.fetchList(entity, opts, function (rows) {
				markStep(key, "done"); assign(rows || []); finish();
			}, function () {
				markStep(key, "done"); assign([]); finish();
			});
		}

		var aid = DataService.normalizeId(accountId);
		var stageField = AppConfig.pipelineField("stage");
		var valueField = AppConfig.pipelineField("value");

		var acctCols = ["name", "accountnumber", "telephone1", "emailaddress1", "websiteurl",
			"industrycode", "accountcategorycode", "creditlimit", "address1_line1", "address1_city",
			"address1_stateorprovince", "address1_postalcode", "address1_country", "ownerid",
			"createdon", "modifiedon", "statecode"];
		if (stageField && acctCols.indexOf(stageField) < 0) { acctCols.push(stageField); }
		if (valueField && acctCols.indexOf(valueField) < 0) { acctCols.push(valueField); }

		run("account", "account", {
			columns: acctCols, idField: "accountid",
			conditions: [{ field: "accountid", op: "eq", value: aid }], pageSize: 1, page: 1
		}, function (rows) { d.account = rows[0] || null; });

		run("contacts", "contact", {
			columns: ["fullname", "jobtitle", "emailaddress1", "telephone1", "mobilephone", "statecode", "modifiedon"],
			idField: "contactid",
			conditions: [{ field: "parentcustomerid", op: "eq", value: aid }],
			orderBy: "modifiedon", desc: true, pageSize: 25, page: 1
		}, function (rows) { d.contacts = rows; });

		run("tasks", "task", {
			columns: ["subject", "description", "scheduledend", "statecode", "prioritycode", "modifiedon", "regardingobjectid"],
			idField: "activityid",
			conditions: [{ field: "regardingobjectid", op: "eq", value: aid }],
			orderBy: "modifiedon", desc: true, pageSize: 25, page: 1
		}, function (rows) { d.tasks = rows; });

		run("phonecalls", "phonecall", {
			columns: ["subject", "description", "directioncode", "scheduledend", "statecode", "modifiedon", "regardingobjectid"],
			idField: "activityid",
			conditions: [{ field: "regardingobjectid", op: "eq", value: aid }],
			orderBy: "modifiedon", desc: true, pageSize: 25, page: 1
		}, function (rows) { d.phonecalls = rows; });

		run("emails", "email", {
			columns: ["subject", "description", "directioncode", "statecode", "createdon", "regardingobjectid"],
			idField: "activityid",
			conditions: [{ field: "regardingobjectid", op: "eq", value: aid }],
			orderBy: "createdon", desc: true, pageSize: 20, page: 1
		}, function (rows) { d.emails = rows; });

		run("appointments", "appointment", {
			columns: ["subject", "description", "scheduledstart", "scheduledend", "location", "statecode", "regardingobjectid"],
			idField: "activityid",
			conditions: [{ field: "regardingobjectid", op: "eq", value: aid }],
			orderBy: "scheduledstart", desc: true, pageSize: 25, page: 1
		}, function (rows) { d.appointments = rows; });
	}

	/* ── Prompt assembly ────────────────────────────────────────────────── */
	function buildSignals(d) {
		var lines = [];
		var stageField = AppConfig.pipelineField("stage");
		var valueField = AppConfig.pipelineField("value");
		var acc = d.account;

		if (acc && stageField) {
			var stage = rawCode(acc, stageField);
			var labels = AppConfig.pipelineStageLabels();
			lines.push("Pipeline stage: " + (stage == null ? "not set" : (labels[stage] || String(stage))));
		}
		if (acc && valueField) {
			lines.push("Estimated / pipeline value: " + fmtMoney(rawCode(acc, valueField)));
		}

		function countOpen(rows) {
			var n = 0;
			(rows || []).forEach(function (r) { var c = rawCode(r, "statecode"); if (c === 0 || c === "0") { n++; } });
			return n;
		}
		lines.push("Open tasks: " + countOpen(d.tasks) + " of " + (d.tasks || []).length);
		lines.push("Open phone calls: " + countOpen(d.phonecalls) + " of " + (d.phonecalls || []).length);
		lines.push("Contacts on record: " + (d.contacts || []).length);
		lines.push("Appointments on record: " + (d.appointments || []).length);

		var dates = [];
		function pushDate(v) { var t = new Date(v).getTime(); if (!isNaN(t)) { dates.push(t); } }
		(d.appointments || []).slice(0, 5).forEach(function (a) { pushDate(prop(a, "scheduledstart")); });
		(d.tasks || []).slice(0, 5).forEach(function (t) { pushDate(prop(t, "modifiedon")); });
		(d.phonecalls || []).slice(0, 5).forEach(function (p) { pushDate(prop(p, "modifiedon")); });
		(d.emails || []).slice(0, 5).forEach(function (e) { pushDate(prop(e, "createdon")); });
		var last = dates.length ? new Date(Math.max.apply(null, dates)).toISOString().slice(0, 10) : "unknown";
		lines.push("Most recent activity date in snapshot: " + last);
		return lines.join("\n");
	}

	function buildPrompt(d, focusLabel) {
		var L = [];
		var acc = d.account;
		L.push("DATA_SCOPE: Mobile app " + APP_LABEL + " (" + PROJECT_LABEL + "), offline Resco CRM snapshot on device using standard Dataverse tables only (account, contact, task, phonecall, email, appointment). Assembly UTC: " + new Date().toISOString() + ".");
		L.push("USER_FOCUS: " + focusLabel + " — weight recommendations and tone accordingly.");
		L.push("");
		L.push("SIGNALS (pre-computed from the CRM rows below; use for trends, do not contradict):");
		L.push(buildSignals(d));
		L.push("");
		L.push("=== CRM DATA FOR ACCOUNT EXECUTIVE SUMMARY ===");
		L.push("");

		L.push("ACCOUNT:");
		if (acc) {
			L.push("Name: " + (prop(acc, "name") || ""));
			L.push("Account number: " + (prop(acc, "accountnumber") || "N/A"));
			L.push("Phone: " + (prop(acc, "telephone1") || "N/A"));
			L.push("Email: " + (prop(acc, "emailaddress1") || "N/A"));
			L.push("Website: " + (prop(acc, "websiteurl") || "N/A"));
			L.push("Industry (code): " + (rawCode(acc, "industrycode") != null ? String(rawCode(acc, "industrycode")) : "N/A"));
			L.push("Credit limit: " + fmtMoney(rawCode(acc, "creditlimit")));
			L.push("Address: " + ([prop(acc, "address1_line1"), prop(acc, "address1_city"), prop(acc, "address1_stateorprovince"), prop(acc, "address1_postalcode"), prop(acc, "address1_country")].filter(Boolean).join(", ") || "N/A"));
			L.push("Owner: " + (prop(acc, "ownerid") || "N/A"));
			L.push("Created / modified: " + fmtDate(prop(acc, "createdon")) + " / " + fmtDate(prop(acc, "modifiedon")));
		} else {
			L.push("(not available)");
		}
		L.push("");

		var contacts = d.contacts || [];
		L.push("CONTACTS (" + contacts.length + ", recent first):");
		if (contacts.length) {
			contacts.forEach(function (c, i) {
				L.push((i + 1) + ". " + [prop(c, "fullname"), prop(c, "jobtitle"), prop(c, "emailaddress1"),
					prop(c, "telephone1") || prop(c, "mobilephone")].filter(Boolean).join(" | "));
			});
		} else { L.push("None on record in this snapshot"); }
		L.push("");

		var appts = d.appointments || [];
		L.push("APPOINTMENTS (" + appts.length + "):");
		if (appts.length) {
			appts.forEach(function (a, i) {
				L.push((i + 1) + ". " + (prop(a, "subject") || "(no subject)") + " | " + fmtDate(prop(a, "scheduledstart")) +
					" | " + (ACTIVITY_STATE[rawCode(a, "statecode")] || "") + (prop(a, "location") ? " | " + prop(a, "location") : "") +
					" | " + clip(prop(a, "description"), 280));
			});
		} else { L.push("None on record in this snapshot"); }
		L.push("");

		var tasks = d.tasks || [];
		L.push("TASKS (" + tasks.length + "):");
		if (tasks.length) {
			tasks.forEach(function (t, i) {
				L.push((i + 1) + ". " + (prop(t, "subject") || "(task)") + " | " + (ACTIVITY_STATE[rawCode(t, "statecode")] || "") +
					" | due " + fmtDate(prop(t, "scheduledend")) + " | " + clip(prop(t, "description"), 320));
			});
		} else { L.push("None on record in this snapshot"); }
		L.push("");

		var calls = d.phonecalls || [];
		L.push("PHONE CALLS (" + calls.length + "):");
		if (calls.length) {
			calls.forEach(function (p, i) {
				L.push((i + 1) + ". " + (prop(p, "subject") || "(call)") + " | " + directionLabel(rawCode(p, "directioncode")) +
					" | " + (ACTIVITY_STATE[rawCode(p, "statecode")] || "") + " | " + fmtDate(prop(p, "scheduledend")) +
					" | " + clip(prop(p, "description"), 320));
			});
		} else { L.push("None on record in this snapshot"); }
		L.push("");

		var emails = d.emails || [];
		L.push("EMAILS (" + emails.length + "):");
		if (emails.length) {
			emails.forEach(function (e, i) {
				L.push((i + 1) + ". " + (prop(e, "subject") || "(no subject)") + " | " + directionLabel(rawCode(e, "directioncode")) +
					" | " + (ACTIVITY_STATE[rawCode(e, "statecode")] || "") + " | " + fmtDate(prop(e, "createdon")) +
					" | " + clip(prop(e, "description"), 360));
			});
		} else { L.push("None on record in this snapshot"); }

		return L.join("\n");
	}

	/* ── OpenRouter Chat Completions call ───────────────────────────────── */
	function extractText(j) {
		if (j.choices && j.choices.length) {
			var msg = j.choices[0].message || j.choices[0].delta || {};
			if (typeof msg.content === "string") { return msg.content; }
			// some providers return content as an array of parts
			if (msg.content && msg.content.length) {
				var parts = [];
				for (var k = 0; k < msg.content.length; k++) {
					if (typeof msg.content[k] === "string") { parts.push(msg.content[k]); }
					else if (msg.content[k] && msg.content[k].text) { parts.push(msg.content[k].text); }
				}
				return parts.join("");
			}
		}
		return "";
	}
	function applyPayload(text, success, fail) {
		try {
			var j = JSON.parse(text);
			if (j.error && (j.error.message || typeof j.error === "string")) {
				return fail(j.error.message || String(j.error));
			}
			var content = extractText(j);
			if (content) { return success(content.trim()); }
			if (j.choices && j.choices[0] && j.choices[0].finish_reason) {
				return fail("Empty response (finish_reason: " + j.choices[0].finish_reason + ").");
			}
			return fail("Empty response from AI provider.");
		} catch (e) { fail("JSON parse error: " + e.message); }
	}
	function httpErr(code, txt, provider) {
		try { var ej = JSON.parse(txt || "{}"); if (ej.error && (ej.error.message || typeof ej.error === "string")) { return (ej.error.message || ej.error) + " (HTTP " + code + ")"; } } catch (ignore) {}
		if (code === 429) {
			return provider === "openai"
				? "Rate limited (HTTP 429). Check your OpenAI usage/billing \u2014 try again shortly."
				: "Rate limited (HTTP 429). Free-tier OpenRouter allows 50 requests/day, 20/min \u2014 try again shortly.";
		}
		if (code === 401) { return "Unauthorized (HTTP 401). The API key was rejected \u2014 check Settings \u2192 AI API Key."; }
		return "HTTP " + code + " \u2014 " + (txt || "").substring(0, 450);
	}
	function handleResp(resp, success, fail, provider) {
		var code = resp.responseCode != null ? resp.responseCode : resp.status;
		var txt = resp.responseText || "";
		if (code === 200) { applyPayload(txt, success, fail); }
		else { fail(httpErr(code, txt, provider)); }
	}
	function authHeaders(key, provider) {
		var h = { Authorization: "Bearer " + key };
		if (provider === "openrouter") {
			if (OR_REFERER) { h["HTTP-Referer"] = OR_REFERER; }
			if (OR_TITLE) { h["X-Title"] = OR_TITLE; }
		}
		return h;
	}

	/* ── Focus modes ───────────────────────────────────────────────────────
	 * Two purpose-built modes instead of a generic "tone" chooser:
	 *   previsit  — everything a rep needs before walking into a meeting/call:
	 *               recent activity, open items, key people, concrete talking points.
	 *   executive — a very short digest of what matters most, for a quick skim.
	 * ------------------------------------------------------------------- */
	var FOCUS_MODES = {
		previsit: {
			id: "previsit",
			labelKey: "ai_focus_previsit",
			label: "Pre-visit brief",
			resultTitleKey: "ai_result_title_previsit",
			maxTokens: 700,
			sections: "## Account Snapshot\n## Key Contacts\n## Recent Activity\n## Open Items\n## Talking Points",
			rules:
				"- Total length: 150\u2013220 words. Write in short, scannable bullets, not paragraphs.\n" +
				"- Account Snapshot: 2\u20133 bullets \u2014 who they are, pipeline stage/value if present, overall relationship health.\n" +
				"- Key Contacts: list the 2\u20134 most relevant contacts by name with their role, and why they matter (e.g. decision-maker, technical contact).\n" +
				"- Recent Activity: 3\u20135 bullets summarizing the most recent tasks, calls, emails and appointments \u2014 reference actual subjects/dates/outcomes from the data, not generic phrases.\n" +
				"- Open Items: list open/overdue tasks and calls by name with due dates, or 'None open' if none.\n" +
				"- Talking Points: exactly 3 numbered, concrete conversation starters or follow-ups a rep can use in the very next interaction, each tied to a specific fact from the data (e.g. reference a past email, an open task, or an upcoming renewal).\n" +
				"- Be specific: use real names, dates, and subjects from the CRM data whenever available. Never say 'various' or 'several' when specific facts exist.\n"
		},
		executive: {
			id: "executive",
			labelKey: "ai_focus_executive",
			label: "Executive summary",
			resultTitleKey: "ai_result_title_executive",
			maxTokens: 350,
			sections: "## Snapshot\n## Highlights\n## Next Steps",
			rules:
				"- Total length: max 100 words. Extremely concise \u2014 scannable in under 15 seconds.\n" +
				"- Snapshot: 1 bullet \u2014 account + pipeline stage/value if present.\n" +
				"- Highlights: 2\u20133 bullets max \u2014 the single most important facts (biggest open risk/opportunity, most recent meaningful touch, key contact). Reference specific names/dates when available.\n" +
				"- Next Steps: exactly 2 numbered actions, tied to CRM facts.\n" +
				"- No filler, no repetition, no generic statements.\n"
		}
	};
	function focusModeOf(id) { return FOCUS_MODES[id] || FOCUS_MODES.previsit; }

	function callAI(dataText, focusId, success, fail) {
		var mode = focusModeOf(focusId);
		var langInstruction = (typeof I18N !== "undefined") ? I18N.t("ai_lang_instruction") : "";

		var instructions =
			"B2B sales brief for " + APP_LABEL + " (" + PROJECT_LABEL + "). " +
			"Use ONLY the CRM data in the user message. Never invent facts \u2014 if information is missing, say so briefly instead of guessing. " +
			"Ground every bullet in the actual contacts, tasks, calls, emails and appointments provided; cite real names, subjects and dates rather than vague summaries. " +
			"Use exactly these sections in order:\n" + mode.sections + "\n\n" +
			"Rules:\n" + mode.rules +
			"- Respect USER_FOCUS. No markdown beyond ## headers, numbered lists and bullets." +
			(langInstruction ? "\n" + langInstruction : "");

		var key = getKey();
		if (!key) { return fail("API key not configured. Add your OpenAI or OpenRouter key in Settings."); }
		var provider = providerOf(key);
		if (!provider) {
			return fail("Unrecognized API key format. Use an OpenAI key ('sk-…') or an OpenRouter key ('sk-or-v1-…'). Check Settings \u2192 AI API Key.");
		}

		var body = {
			model: provider === "openai" ? OPENAI_MODEL : OPENROUTER_MODEL,
			messages: [
				{ role: "system", content: instructions },
				{ role: "user", content: dataText }
			],
			max_tokens: mode.maxTokens,
			temperature: 0.2
		};
		if (provider === "openrouter") {
			if (ENABLE_ZDR) { body.provider = { zdr: true }; }
			if (ENABLE_WEB_SEARCH) { body.tools = [{ type: "openrouter:web_search" }]; }
		}
		var payload = JSON.stringify(body);

		var url = provider === "openai"
			? "https://api.openai.com/v1/chat/completions"
			: "https://openrouter.ai/api/v1/chat/completions";

		if (typeof MobileCRM !== "undefined" && MobileCRM.Services && MobileCRM.Services.HttpWebRequest) {
			try {
				var req = new MobileCRM.Services.HttpWebRequest();
				req.method = "POST";
				req.contentType = "application/json";
				req.headers = authHeaders(key, provider);
				req.setBody(payload, "UTF-8");
				if (typeof req.sendAsync === "function") {
					req.sendAsync(url).then(function (resp) { handleResp(resp, success, fail, provider); })
						.catch(function (err) {
							var msg = (err && err.responseText) ? err.responseText : (err && err.message ? err.message : String(err));
							fail("HttpWebRequest \u2014 " + msg.substring(0, 900));
						});
				} else {
					req.send(url, function (resp) { handleResp(resp, success, fail, provider); }, null);
				}
			} catch (e) { fail("HttpWebRequest setup failed \u2014 " + (e.message || String(e))); }
			return;
		}

		var xhr = new XMLHttpRequest();
		xhr.open("POST", url, true);
		var h = authHeaders(key, provider);
		Object.keys(h).forEach(function (n) { xhr.setRequestHeader(n, h[n]); });
		xhr.setRequestHeader("Content-Type", "application/json");
		xhr.timeout = 90000;
		xhr.onreadystatechange = function () {
			if (xhr.readyState !== 4) { return; }
			if (xhr.status === 200) { applyPayload(xhr.responseText, success, fail); }
			else if (xhr.status === 0) { fail("XHR blocked \u2014 update app / use HttpWebRequest path."); }
			else { fail(httpErr(xhr.status, xhr.responseText || "", provider)); }
		};
		xhr.ontimeout = function () { fail("Request timed out after 90s."); };
		xhr.onerror = function () { fail("XHR blocked \u2014 Resco WebView may disallow outbound HTTP."); };
		xhr.send(payload);
	}

	/* ── Markdown renderer (section cards) ──────────────────────────────── */
	function sectionSlug(t) {
		return String(t || "").toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "") || "section";
	}
	function inlineMd(text) {
		var links = [];
		text = esc(text);
		text = text.replace(/\[([^\]]+)\]\((https?:\/\/[^\s)]+)\)/g, function (m, label, url) {
			var tok = "@@L" + links.length + "@@";
			links.push('<a href="' + url + '" target="_blank" rel="noopener">' + label + "</a>");
			return tok;
		});
		text = text.replace(/(https?:\/\/[^\s<]+[^.,;:)\]\s<])/g, function (url) {
			var tok = "@@L" + links.length + "@@";
			links.push('<a href="' + url + '" target="_blank" rel="noopener">' + url.replace(/^https?:\/\/(www\.)?/i, "") + "</a>");
			return tok;
		});
		text = text.replace(/\*\*(.+?)\*\*/g, "<strong>$1</strong>");
		text = text.replace(/\*(.+?)\*/g, "<em>$1</em>");
		text = text.replace(/_(.+?)_/g, "<em>$1</em>");
		links.forEach(function (html, i) { text = text.replace("@@L" + i + "@@", html); });
		return text;
	}
	function renderMarkdown(text) {
		var lines = text.split("\n");
		var html = "", inList = false, listTag = "ul", inSection = false;
		function closeList() { if (inList) { html += "</" + listTag + ">"; inList = false; listTag = "ul"; } }
		function closeSection() { closeList(); if (inSection) { html += "</section>"; inSection = false; } }
		lines.forEach(function (line) {
			if (/^### /.test(line)) { closeList(); html += "<h3>" + inlineMd(line.slice(4)) + "</h3>"; }
			else if (/^## /.test(line)) {
				closeSection();
				var title = line.slice(3);
				html += '<section class="ai-section ai-sec-' + sectionSlug(title) + '"><h2>' + inlineMd(title) + "</h2>";
				inSection = true;
			}
			else if (/^# /.test(line)) { closeSection(); html += "<h1>" + inlineMd(line.slice(2)) + "</h1>"; }
			else if (/^---+$/.test(line.trim())) { closeList(); html += "<hr>"; }
			else if (/^\d+\.\s/.test(line)) {
				if (!inList || listTag !== "ol") { closeList(); listTag = "ol"; html += "<ol>"; inList = true; }
				html += "<li>" + inlineMd(line.replace(/^\d+\.\s+/, "")) + "</li>";
			}
			else if (/^[-*] /.test(line)) {
				if (!inList || listTag !== "ul") { closeList(); listTag = "ul"; html += "<ul>"; inList = true; }
				html += "<li>" + inlineMd(line.slice(2)) + "</li>";
			}
			else if (line.trim() === "") { closeList(); }
			else { closeList(); html += "<p>" + inlineMd(line) + "</p>"; }
		});
		closeSection();
		return html;
	}

	var SPARK = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M12 3v4M12 17v4M3 12h4M17 12h4M5.6 5.6l2.8 2.8M15.6 15.6l2.8 2.8M18.4 5.6l-2.8 2.8M8.4 15.6l-2.8 2.8"/></svg>';
	var BOLT = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><polygon points="13 2 3 14 12 14 11 22 21 10 12 10 13 2"/></svg>';

	function getFocusKeys() {
		return [FOCUS_MODES.previsit, FOCUS_MODES.executive];
	}
	function getStepLabel(k) {
		var map = {
			account: "ai_step_account", contacts: "ai_step_contacts", tasks: "ai_step_tasks",
			phonecalls: "ai_step_phonecalls", emails: "ai_step_emails", appointments: "ai_step_appointments"
		};
		return map[k] ? I18N.t(map[k]) : k;
	}

	/* ── Mount: build the card and wire the generate flow ───────────────── */
	function mount(container, accountId, accountName) {
		var focusVal = "previsit";
		var lastSummary = "";

		var card = el('<div class="card ai-card"></div>');

		var head = el('<div class="ai-head"><div class="ai-badge"><span class="ai-badge-ico"></span>' +
			esc(I18N.t("ai_badge")) + '</div>' +
			'<div class="ai-sub">' + esc(accountName || I18N.t("entity_account")) + "</div></div>");
		head.querySelector(".ai-badge-ico").innerHTML = SPARK;
		card.appendChild(head);

		var focusRow = el('<div class="ai-focus"><span class="ai-focus-lbl">' + esc(I18N.t("ai_focus_label")) + '</span></div>');
		getFocusKeys().forEach(function (f, i) {
			var chip = el('<button type="button" class="ai-chip' + (i === 0 ? " selected" : "") + '">' + esc(I18N.t(f.labelKey)) + "</button>");
			chip.onclick = function () {
				focusRow.querySelectorAll(".ai-chip").forEach(function (c) { c.classList.remove("selected"); });
				chip.classList.add("selected");
				focusVal = f.id;
			};
			focusRow.appendChild(chip);
		});
		card.appendChild(focusRow);

		var genBtn = el('<button class="ai-generate"><span class="ai-gen-ico"></span>' + esc(I18N.t("ai_generate")) + '</button>');
		genBtn.querySelector(".ai-gen-ico").innerHTML = BOLT;
		card.appendChild(genBtn);

		var loading = el('<div class="ai-loading"><div class="ai-spinner"></div>' +
			'<div class="ai-step-main">' + esc(I18N.t("ai_gathering")) + '</div><div class="ai-steps"></div></div>');
		var stepsBox = loading.querySelector(".ai-steps");
		STEP_KEYS.concat(["openai"]).forEach(function (k) {
			var lbl = k === "openai" ? I18N.t("ai_step_generating") : getStepLabel(k);
			stepsBox.appendChild(el('<div class="ai-step" data-step="' + k + '"><span class="ai-dot"></span>' + esc(lbl) + "</div>"));
		});
		card.appendChild(loading);

		var errBox = el('<div class="ai-error"></div>');
		card.appendChild(errBox);

		var resultWrap = el('<div class="ai-result-wrap"><div class="ai-result-hdr"><span class="ai-result-title">' +
			esc(I18N.t(focusModeOf(focusVal).resultTitleKey)) + '</span>' +
			'<button class="ai-copy">' + esc(I18N.t("ai_copy")) + '</button></div><div class="ai-result md"></div></div>');
		var resultBody = resultWrap.querySelector(".ai-result");
		var resultTitle = resultWrap.querySelector(".ai-result-title");
		var copyBtn = resultWrap.querySelector(".ai-copy");
		card.appendChild(resultWrap);

		function markStep(key, state) {
			var node = stepsBox.querySelector('[data-step="' + key + '"]');
			if (node) { node.className = "ai-step" + (state === "active" ? " active" : state === "done" ? " done" : ""); }
		}
		function showError(msg) { errBox.textContent = "Error: " + msg; errBox.classList.add("visible"); }
		function clearError() { errBox.textContent = ""; errBox.classList.remove("visible"); }

		copyBtn.onclick = function () {
			if (!lastSummary) { return; }
			function flash() {
				copyBtn.textContent = I18N.t("ai_copied");
				setTimeout(function () { copyBtn.textContent = I18N.t("ai_copy"); }, 1800);
			}
			if (navigator.clipboard && navigator.clipboard.writeText) {
				navigator.clipboard.writeText(lastSummary).then(flash).catch(fallback);
			} else { fallback(); }
			function fallback() {
				var ta = document.createElement("textarea");
				ta.value = lastSummary; ta.style.cssText = "position:fixed;opacity:0;top:0;left:0;";
				document.body.appendChild(ta); ta.select();
				try { document.execCommand("copy"); flash(); } catch (e) {}
				document.body.removeChild(ta);
			}
		};

		genBtn.onclick = function () {
			clearError();
			resultWrap.classList.remove("visible");
			genBtn.disabled = true;
			STEP_KEYS.concat(["openai"]).forEach(function (k) { markStep(k, ""); });
			loading.classList.add("visible");
			loading.querySelector(".ai-step-main").textContent = I18N.t("ai_gathering");

			gather(accountId, markStep, function (data) {
				markStep("openai", "active");
				loading.querySelector(".ai-step-main").textContent = I18N.t("ai_calling");
				var mode = focusModeOf(focusVal);
				var promptText = buildPrompt(data, mode.label);
				resultTitle.textContent = I18N.t(mode.resultTitleKey);
				callAI(promptText, focusVal, function (summary) {
					markStep("openai", "done");
					lastSummary = summary;
					loading.classList.remove("visible");
					resultBody.innerHTML = renderMarkdown(summary);
					resultWrap.classList.add("visible");
					genBtn.disabled = false;
					genBtn.querySelector(".ai-gen-ico").innerHTML = BOLT;
					genBtn.childNodes[1].nodeValue = " " + I18N.t("ai_regenerate");
				}, function (err) {
					loading.classList.remove("visible");
					showError(err);
					genBtn.disabled = false;
				});
			}, function (err) {
				loading.classList.remove("visible");
				showError(err);
				genBtn.disabled = false;
			});
		};

		if (!DataService.inBridge) {
			genBtn.disabled = true;
			showError(I18N.t("ai_not_in_bridge"));
		}

		container.appendChild(card);
	}

	return { mount: mount };
})();
