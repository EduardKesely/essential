/* =========================================================================
 * Sales CRM UI Replacement — router & screens
 * Routes:
 *   #/home
 *   #/list/{entity}
 *   #/form/{entity}/{id}      (id omitted => new record)
 *   #/calendar/{view}/{yyyy-mm-dd}
 * ========================================================================= */
(function () {
	"use strict";

	var $main, $title, $back, $new, $sync, $settings;
	var listState = {}; // per-entity: { search, page, rows, filterId }
	var newRecordPrefill = null; // { entity, props: {..} } applied to next "new" form

	/* ---------------- formatting helpers ---------------- */
	var fmt = {
		date: function (v) {
			if (!v) { return ""; }
			var d = (v instanceof Date) ? v : new Date(v);
			if (isNaN(d.getTime())) { return ""; }
			return d.toLocaleDateString(undefined, { day: "numeric", month: "short", year: "numeric" });
		},
		time: function (v) {
			if (!v) { return ""; }
			var d = (v instanceof Date) ? v : new Date(v);
			if (isNaN(d.getTime())) { return ""; }
			return d.toLocaleTimeString(undefined, { hour: "2-digit", minute: "2-digit" });
		},
		dateTime: function (v) {
			if (!v) { return ""; }
			return fmt.date(v) + " " + fmt.time(v);
		},
		money: function (v, opts) {
			if (v === null || v === undefined || v === "") { return ""; }
			if (typeof v === "object" && v.value !== undefined) { v = v.value; }
			var n = Number(v);
			if (isNaN(n)) { return ""; }
			var sym = (typeof AppConfig !== "undefined" && AppConfig.currencySymbol) || "";
			if (opts && opts.abbreviate && Math.abs(n) >= 1000) {
				var div = Math.abs(n) >= 1000000 ? 1000000 : 1000;
				var suffix = div === 1000000 ? "M" : "K";
				return sym + (n / div).toLocaleString(undefined, { maximumFractionDigits: 1 }) + suffix;
			}
			return sym + n.toLocaleString(undefined, { maximumFractionDigits: 0 });
		}
	};

	function esc(s) {
		return String(s === null || s === undefined ? "" : s)
			.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;")
			.replace(/"/g, "&quot;");
	}

	function el(html) {
		var t = document.createElement("div");
		t.innerHTML = html;
		return t.firstElementChild;
	}

	/* icon: trusted SVG from AppConfig.icons — injected as markup */
	function iconBox(cls, color, tint, svg) {
		var box = el('<div class="' + cls + '"></div>');
		box.style.background = tint || "rgba(255,255,255,.14)";
		box.style.color = color || "currentColor";
		box.innerHTML = svg;
		return box;
	}

	function toLocalInput(v, dateOnly) {
		if (!v) { return ""; }
		var d = (v instanceof Date) ? v : new Date(v);
		if (isNaN(d.getTime())) { return ""; }
		function p(n) { return n < 10 ? "0" + n : "" + n; }
		var s = d.getFullYear() + "-" + p(d.getMonth() + 1) + "-" + p(d.getDate());
		if (dateOnly) { return s; }
		return s + "T" + p(d.getHours()) + ":" + p(d.getMinutes());
	}

	/* ---------------- router ---------------- */
	function navigate(route) { location.hash = route; }

	function parseHash() {
		var h = location.hash.replace(/^#\/?/, "");
		var parts = h.split("/").filter(function (x) { return x !== ""; });
		return parts.length ? parts : ["home"];
	}

	/* ---------------- manual synchronization ---------------- */
	var isSyncing = false;
	var syncSafetyTimer = null;

	function resetSyncButton() {
		isSyncing = false;
		if (syncSafetyTimer) { clearTimeout(syncSafetyTimer); syncSafetyTimer = null; }
		if ($sync) { $sync.classList.remove("syncing"); $sync.disabled = false; }
	}

	function triggerSync() {
		if (isSyncing) { return; }
		if (typeof MobileCRM === "undefined" || !MobileCRM.Application || (!MobileCRM.Application.synchronizeOnForeground && !MobileCRM.Application.synchronize)) {
			alert("Synchronization is only available inside the Resco Mobile CRM app.");
			return;
		}
		isSyncing = true;
		$sync.classList.add("syncing");
		$sync.disabled = true;
		try {
			// synchronizeOnForeground forces the full interactive sync (login/setup dialog when
			// needed, standard progress UI) and is required to pull down new customization files
			// (HTML/JS/CSS). Plain synchronize() may silently stay in the background and skip that.
			if (typeof MobileCRM.Application.synchronizeOnForeground === "function") {
				MobileCRM.Application.synchronizeOnForeground(true);
			} else {
				MobileCRM.Application.synchronize(false);
			}
		} catch (e) {
			resetSyncButton();
			alert("Could not start synchronization: " + e);
			return;
		}
		// safety fallback in case the device never reports completion (e.g. sync cancelled)
		syncSafetyTimer = setTimeout(resetSyncButton, 60000);
	}

	/* ---------------- bottom navigation ---------------- */
	var navItems = [
		{ id: "home", labelKey: "nav_home", icon: function () { return AppConfig.icons.home; }, route: "#/home", match: function (p) { return p[0] === "home" || !p[0]; } },
		{ id: "calendar", labelKey: "nav_calendar", icon: function () { return AppConfig.icons.calendar; }, route: "#/calendar/agenda", match: function (p) { return p[0] === "calendar"; } },
		{ id: "accounts", labelKey: "nav_accounts", icon: function () { return AppConfig.icons.building; }, route: "#/list/account", match: function (p) { return (p[0] === "list" || p[0] === "form") && p[1] === "account"; } },
		{ id: "contacts", labelKey: "nav_contacts", icon: function () { return AppConfig.icons.people; }, route: "#/list/contact", match: function (p) { return (p[0] === "list" || p[0] === "form") && p[1] === "contact"; } }
	];

	function buildNav() {
		var $nav = document.getElementById("app-nav");
		$nav.innerHTML = "";
		navItems.forEach(function (it) {
			var btn = el('<button class="nav-item" data-nav="' + it.id + '">' +
				'<span class="nav-ico"></span><span class="nav-lbl">' + esc(I18N.t(it.labelKey)) + "</span></button>");
			btn.querySelector(".nav-ico").innerHTML = it.icon();
			btn.onclick = function () { navigate(it.route); };
			$nav.appendChild(btn);
		});
	}

	function updateNav(parts) {
		var $nav = document.getElementById("app-nav");
		navItems.forEach(function (it) {
			var btn = $nav.querySelector('[data-nav="' + it.id + '"]');
			if (btn) { btn.classList.toggle("active", !!it.match(parts)); }
		});
	}

	function render() {
		/* native-style screen transition (opacity only) */
		$main.style.animation = "none";
		void $main.offsetHeight;
		$main.style.animation = "screen-in .18s ease-out";

		var parts = parseHash();
		var screen = parts[0];
		$back.classList.toggle("hidden", screen === "home" || screen === "settings" || !screen);
		$new.classList.add("hidden");
		$new.onclick = null;
		$sync.classList.add("hidden");
		$sync.onclick = null;
		$settings.classList.add("hidden");
		$settings.onclick = null;
		updateNav(parts);

		if (screen === "list" && parts[1]) { renderList(parts[1]); }
		else if (screen === "form" && parts[1]) { renderForm(parts[1], parts[2] || null); }
		else if (screen === "upsell") { renderUpsell(); }
		else if (screen === "settings") { renderSettings(); }
		else if (screen === "calendar") {
			// + on calendar creates a new appointment
			$new.classList.remove("hidden");
			$new.onclick = function () { navigate("#/form/appointment"); };
			CalendarView.render($main, $title, parts[1] || "agenda", parts[2] || null);
		}
		else {
			// manual sync icon and settings gear live on the home screen only
			$sync.classList.remove("hidden");
			$sync.onclick = triggerSync;
			$settings.classList.remove("hidden");
			$settings.onclick = function () { navigate("#/settings"); };
			renderHome();
		}
	}

	/* small date helpers for home */
	function dateKeyOf(d) {
		function p(n) { return n < 10 ? "0" + n : "" + n; }
		return d.getFullYear() + "-" + p(d.getMonth() + 1) + "-" + p(d.getDate());
	}

	function initialsOf(name) {
		var parts = String(name || "").trim().split(/\s+/).filter(Boolean);
		if (!parts.length) { return "?"; }
		var a = parts[0].charAt(0);
		var b = parts.length > 1 ? parts[parts.length - 1].charAt(0) : "";
		return (a + b).toUpperCase();
	}

	/* =========================================================
	 * HOME — field rep "my day": route hero + quick actions +
	 * KPIs + workspace tiles + pipeline
	 * ========================================================= */
	function renderHome() {
		$title.textContent = I18N.t("home_title");
		$main.innerHTML = "";

		/* greeting */
		var now = new Date();
		var h = now.getHours();
		var greetKey = h < 12 ? "greeting_morning" : h < 18 ? "greeting_afternoon" : "greeting_evening";
		var locale = I18N.locale();
		var dateStr = now.toLocaleDateString(locale, { weekday: "long", day: "numeric", month: "long" });
		$main.appendChild(el('<div class="home-hello">' +
			'<div class="home-hello-kicker">' + esc(dateStr) + "</div>" +
			'<div class="home-hello-title">' + esc(I18N.t(greetKey)) + "</div></div>"));

		/* today's route hero */
		var route = el('<div class="route-card">' +
			'<div class="route-hdr"><div>' +
			'<div class="route-kicker">' + esc(I18N.t("home_visits_kicker")) + '</div>' +
			'<div class="route-count"><span data-k="today">\u2013</span><small data-k="next"></small></div>' +
			"</div>" +
			'<button class="route-open">' + esc(I18N.t("btn_open_day")) + '</button></div>' +
			'<div class="route-list"><div class="route-empty">' + esc(I18N.t("home_loading")) + '</div></div></div>');
		route.querySelector(".route-open").onclick = function () {
			navigate("#/calendar/day/" + dateKeyOf(new Date()));
		};
		$main.appendChild(route);

		/* KPI strip */
		var kpis = el('<div class="kpi-strip">' +
			'<div class="kpi kpi-accent"><div class="kpi-num" data-k="value">\u2014</div><div class="kpi-lbl">' + esc(I18N.t("home_kpi_pipeline")) + '</div></div>' +
			'<div class="kpi"><div class="kpi-num" data-k="accounts">\u2013</div><div class="kpi-lbl">' + esc(I18N.t("home_kpi_accounts")) + '</div></div>' +
			'<div class="kpi"><div class="kpi-num" data-k="upcoming">\u2013</div><div class="kpi-lbl">' + esc(I18N.t("home_kpi_upcoming")) + '</div></div></div>');
		$main.appendChild(kpis);

		/* workspace tiles (config-driven, existing tables only) */
		var secTiles = el('<div class="sec-title"><h2>' + esc(I18N.t("home_workspace")) + '</h2></div>');
		$main.appendChild(secTiles);
		var tiles = el('<div class="tiles"></div>');
		AppConfig.homeTiles.forEach(function (t) {
			var icon, label, color, tint, onTap;
			if (t.kind === "calendar") {
				icon = t.icon; label = I18N.t("entity_calendar"); color = t.color; tint = t.tint;
				onTap = function () { navigate("#/calendar/agenda"); };
			} else if (t.kind === "upsell") {
				icon = t.icon; label = t.label; color = t.color; tint = t.tint;
				onTap = function () { navigate("#/upsell"); };
			} else {
				var e = AppConfig.entities[t.entity];
				icon = e.icon; label = I18N.t("entity_" + t.entity + "s") || e.displayName; color = e.color; tint = e.tint;
				onTap = (function (name) { return function () { navigate("#/list/" + name); }; })(t.entity);
			}
			var tile = el('<div class="tile"><div class="tile-label">' + esc(label) + '</div><div class="tile-sub" data-count>' + (t.sub ? esc(t.sub) : "&nbsp;") + "</div></div>");
			tile.style.background = tint;
			var ic = iconBox("tile-icon", color, "#FFFFFF", icon);
			tile.insertBefore(ic, tile.firstChild);
			tile.onclick = onTap;
			tile.setAttribute("data-tile", t.kind === "entity" ? t.entity : t.kind);
			tiles.appendChild(tile);
		});
		$main.appendChild(tiles);

		/* upsell promo banner */
		var promo = el('<div class="promo-banner">' +
			'<div class="promo-ico"></div>' +
			'<div class="promo-body"><div class="promo-title">' + esc(I18N.t("promo_title")) + '</div>' +
			'<div class="promo-text">' + esc(I18N.t("promo_text")) + '</div></div>' +
			'<div class="promo-cta">' + esc(I18N.t("promo_cta")) + '</div></div>');
		promo.querySelector(".promo-ico").innerHTML = AppConfig.icons.clipboard;
		promo.onclick = function () { navigate("#/upsell"); };
		$main.appendChild(promo);

		DataService.fetchDashboard(function (dash) {
			if (!dash) { return; }

			/* KPIs */
			kpis.querySelector('[data-k="value"]').textContent = fmt.money(dash.totalValue, { abbreviate: true }) || (AppConfig.currencySymbol + "0");
			kpis.querySelector('[data-k="accounts"]').textContent = dash.totalAccounts;
			kpis.querySelector('[data-k="upcoming"]').textContent = dash.upcomingAppointments;

			/* route hero */
			var today = dash.todayAppointments || [];
			route.querySelector('[data-k="today"]').textContent = today.length;
			var nowT = new Date();
			var next = null;
			today.forEach(function (r) {
				var d = new Date(r.properties.scheduledstart);
				if (!isNaN(d.getTime()) && d >= nowT && (!next || d < next)) { next = d; }
			});
			route.querySelector('[data-k="next"]').textContent =
				today.length ? (next ? I18N.t("home_next") + fmt.time(next) : I18N.t("home_all_done")) : "";

			var listBox = route.querySelector(".route-list");
			listBox.innerHTML = "";
			if (!today.length) {
				var emptyBox = el('<div class="route-empty">' + esc(I18N.t("home_no_visits")) +
					'<button class="route-plan">' + esc(I18N.t("btn_schedule")) + '</button></div>');
				emptyBox.querySelector(".route-plan").onclick = function (ev) {
					ev.stopPropagation();
					navigate("#/form/appointment");
				};
				listBox.appendChild(emptyBox);
			} else {
				today.forEach(function (r) {
					var p = r.properties;
					var rid = r.id || p.activityid;
					var start = p.scheduledstart ? new Date(p.scheduledstart) : null;
					var end = p.scheduledend ? new Date(p.scheduledend) : null;
					var done = end && !isNaN(end.getTime()) && end < nowT;
					var isNext = !done && next && start && !isNaN(start.getTime()) && start.getTime() === next.getTime();
					var orgName = (p.regardingobjectid && p.regardingobjectid.primaryName) || "";
					var subLine = [orgName, p.location].filter(Boolean).join(" \u00B7 ");
					var stop = el('<div class="route-stop' + (done ? " done" : "") + (isNext ? " next" : "") + '">' +
						'<div class="route-dot-col"><div class="route-dot"></div></div>' +
						'<div class="route-time">' + esc(fmt.time(p.scheduledstart)) + "</div>" +
						'<div class="route-body"><div class="route-title-row">' +
						'<div class="route-title">' + esc(p.subject || I18N.t("cal_no_subject")) + "</div>" +
						(isNext ? '<span class="route-tag">' + esc(I18N.t("home_next_tag")) + "</span>" : "") + "</div>" +
						'<div class="route-loc">' + esc(subLine) + "</div></div>" +
						'<div class="route-chev">\u203A</div></div>');
					stop.onclick = function () {
						if (rid) { navigate("#/form/appointment/" + DataService.normalizeId(rid)); }
					};
					listBox.appendChild(stop);
				});
			}

			/* tile subtitles */
			var accTile = tiles.querySelector('[data-tile="account"] [data-count]');
			if (accTile) { accTile.textContent = dash.totalAccounts + " records"; }
			var apptTile = tiles.querySelector('[data-tile="appointment"] [data-count]');
			if (apptTile) { apptTile.textContent = dash.upcomingAppointments + " upcoming"; }
			var calTile = tiles.querySelector('[data-tile="calendar"] [data-count]');
			if (calTile) { calTile.textContent = today.length + " today"; }
		});
	}

	/* =========================================================
	 * LIST (generic, config-driven) — search, filters, bulk select
	 * ========================================================= */
	function resolveFilterConditions(filter) {
		if (!filter) { return []; }
		var c = filter.conditions;
		return (typeof c === "function") ? c() : (c || []);
	}

	function renderList(entityName) {
		var cfg = AppConfig.entities[entityName];
		if (!cfg) { navigate("#/home"); return; }
		$title.textContent = cfg.displayName;
		$new.classList.remove("hidden");
		$new.onclick = function () { navigate("#/form/" + entityName); };

		var st = listState[entityName] || (listState[entityName] = { search: "", page: 1, rows: [], filterId: "all" });
		var selectMode = false;
		var selected = {}; // id -> true
		$main.innerHTML = "";

		/* search + select toggle */
		var bar = el('<div class="searchbar"><input type="text" placeholder="' +
			esc(I18N.t("list_search_placeholder", { entity: cfg.displayName.toLowerCase() })) + '" value="' + esc(st.search) + '" />' +
			'<button class="select-btn">' + esc(I18N.t("btn_select")) + '</button></div>');
		var input = bar.querySelector("input");
		var selectBtn = bar.querySelector(".select-btn");
		var debounce = null;
		input.oninput = function () {
			clearTimeout(debounce);
			debounce = setTimeout(function () {
				st.search = input.value.trim();
				st.page = 1; st.rows = [];
				loadPage();
			}, 350);
		};
		$main.appendChild(bar);

		/* filter chips */
		var filters = cfg.list.filters || [];
		if (filters.length) {
			var chips = el('<div class="chips"></div>');
			filters.forEach(function (f) {
				var chip = el('<button class="chip' + (st.filterId === f.id ? " active" : "") + '">' + esc(f.label) + "</button>");
				chip.onclick = function () {
					st.filterId = f.id;
					st.page = 1; st.rows = [];
					chips.querySelectorAll(".chip").forEach(function (c) { c.classList.remove("active"); });
					chip.classList.add("active");
					loadPage();
				};
				chips.appendChild(chip);
			});
			$main.appendChild(chips);
		}

		var listBox = el('<div class="list"></div>');
		$main.appendChild(listBox);
		var footer = el('<div></div>');
		$main.appendChild(footer);

		/* bulk action bar (hidden until select mode) */
		var bulkBar = el('<div class="bulkbar hidden">' +
			'<span class="bulk-count">' + esc(I18N.t("list_selected", { n: 0 })) + '</span>' +
			'<button class="bulk-del">' + esc(I18N.t("btn_delete")) + '</button></div>');
		$main.appendChild(bulkBar);
		var bulkCount = bulkBar.querySelector(".bulk-count");
		var bulkDel = bulkBar.querySelector(".bulk-del");

		function selectedIds() {
			return Object.keys(selected).filter(function (k) { return selected[k]; });
		}

		function updateBulkBar() {
			var n = selectedIds().length;
			bulkCount.textContent = I18N.t("list_selected", { n: n });
			bulkDel.disabled = !n;
		}

		function setSelectMode(on) {
			selectMode = on;
			selected = {};
			selectBtn.textContent = on ? I18N.t("btn_cancel") : I18N.t("btn_select");
			selectBtn.classList.toggle("active", on);
			bulkBar.classList.toggle("hidden", !on);
			updateBulkBar();
			drawRows();
		}

		selectBtn.onclick = function () { setSelectMode(!selectMode); };

		bulkDel.onclick = function () {
			var ids = selectedIds();
			if (!ids.length) { return; }
			if (!confirm(I18N.t("bulk_delete_confirm", { n: ids.length }))) { return; }
			bulkDel.disabled = true;
			bulkDel.textContent = I18N.t("btn_deleting");
			DataService.deleteRecords(entityName, ids, function (ok, errors) {
				bulkDel.textContent = I18N.t("btn_delete");
				if (errors.length) {
					alert(I18N.t("bulk_deleted_errors", { ok: ok, err: errors.length }) + errors[0]);
				}
				setSelectMode(false);
				st.page = 1; st.rows = [];
				loadPage();
			});
		};

		function rowNode(r) {
			var p = r.properties;
			var recordId = DataService.normalizeId(r.id || p[cfg.idField]);
			var title = p[cfg.list.title] || "(untitled)";
			var sub = cfg.list.subtitle ? cfg.list.subtitle(p) : "";
			var meta = cfg.list.meta ? cfg.list.meta(p, fmt) : "";

			var node = el(
				'<div class="list-row">' +
				(selectMode ? '<div class="row-check' + (selected[recordId] ? " on" : "") + '"></div>' : "") +
				'<div class="row-body"><div class="row-title">' + esc(title) + "</div>" +
				'<div class="row-sub">' + esc(sub) + "</div></div>" +
				'<div class="row-meta">' + esc(meta) + "</div>" +
				(selectMode ? "" : '<div class="row-chev">\u203A</div>') + "</div>");
			var iconTarget = selectMode ? node.children[1] : node.firstChild;
			if (entityName === "account" || entityName === "contact") {
				var av = el('<div class="row-avatar">' + esc(initialsOf(title)) + "</div>");
				av.style.background = cfg.tint;
				av.style.color = cfg.color;
				node.insertBefore(av, iconTarget);
			} else {
				node.insertBefore(iconBox("row-icon", cfg.color, cfg.tint, cfg.icon), iconTarget);
			}

			node.onclick = function () {
				if (selectMode) {
					if (!recordId) { return; }
					selected[recordId] = !selected[recordId];
					node.querySelector(".row-check").classList.toggle("on", !!selected[recordId]);
					updateBulkBar();
					return;
				}
				if (!recordId) { alert(I18N.t("form_cannot_open")); return; }
				navigate("#/form/" + entityName + "/" + recordId);
			};
			return node;
		}

		function drawRows() {
			listBox.innerHTML = "";
			if (!st.rows.length) {
				listBox.appendChild(el('<div class="empty">' + esc(I18N.t("list_no_records")) + '</div>'));
			} else {
				st.rows.forEach(function (r) { listBox.appendChild(rowNode(r)); });
			}
		}

		function loadPage() {
			footer.innerHTML = '<div class="loading">' + esc(I18N.t("list_loading")) + '</div>';
			var filter = null;
			for (var i = 0; i < filters.length; i++) {
				if (filters[i].id === st.filterId) { filter = filters[i]; break; }
			}
			DataService.fetchList(entityName, {
				columns: cfg.list.columns,
				idField: cfg.idField,
				search: st.search,
				searchFields: cfg.list.searchFields,
				conditions: resolveFilterConditions(filter),
				orderBy: cfg.list.orderBy,
				desc: cfg.list.desc,
				page: st.page,
				pageSize: AppConfig.listPageSize
			}, function (rows) {
				if (st.page === 1) { st.rows = rows; }
				else { st.rows = st.rows.concat(rows); }
				drawRows();
				footer.innerHTML = "";
			if (rows.length >= AppConfig.listPageSize) {
				var more = el('<button class="load-more">' + esc(I18N.t("btn_load_more")) + '</button>');
				more.onclick = function () { st.page++; loadPage(); };
				footer.appendChild(more);
			}
		}, function (err) {
			footer.innerHTML = '<div class="empty">' + esc(I18N.t("list_failed")) + ' ' + esc(err) + "</div>";
			});
		}

		if (st.rows.length) { drawRows(); } // instant back-nav
		loadPage();
	}

	/* =========================================================
	 * FORM (generic, config-driven)
	 * ========================================================= */
	function buildPipelineFields() {
		var pf = AppConfig.pipelineField;
		var fields = [];
		var stage = pf("stage");
		if (stage) {
			fields.push({ name: stage, label: "Sales Stage", type: "picklist", options: AppConfig.pipelineStageLabels() });
		}
		var value = pf("value");
		if (value) { fields.push({ name: value, label: "Estimated Value", type: "money" }); }
		var closeDate = pf("closeDate");
		if (closeDate) { fields.push({ name: closeDate, label: "Expected Close Date", type: "date" }); }
		var prob = pf("probability");
		if (prob) { fields.push({ name: prob, label: "Probability (%)", type: "int" }); }
		var next = pf("nextStep");
		if (next) { fields.push({ name: next, label: "Next Step", type: "text" }); }
		return fields;
	}

	/* all attribute names a form needs (used by the fetch fallback) */
	function formFieldNames(cfg) {
		var names = [];
		cfg.form.sections.forEach(function (s) {
			var fields = s.pipeline ? buildPipelineFields() : s.fields;
			fields.forEach(function (f) {
				if (names.indexOf(f.name) < 0) { names.push(f.name); }
			});
		});
		return names;
	}

	function fieldEditor(field, value, ctx) {
		var wrap = el('<div class="form-field"><label>' + esc(field.label) +
			(field.required ? ' <span class="req">*</span>' : "") + "</label></div>");
		var inputEl = null;

		switch (field.type) {
			case "memo":
				inputEl = document.createElement("textarea");
				inputEl.value = value === null || value === undefined ? "" : value;
				break;
			case "picklist":
				inputEl = document.createElement("select");
				inputEl.appendChild(new Option("\u2014", ""));
				Object.keys(field.options || {}).forEach(function (k) {
					inputEl.appendChild(new Option(field.options[k], k));
				});
				inputEl.value = (value === null || value === undefined) ? "" : String(value);
				break;
			case "boolean":
				inputEl = document.createElement("select");
				inputEl.appendChild(new Option("\u2014", ""));
				inputEl.appendChild(new Option("Yes", "true"));
				inputEl.appendChild(new Option("No", "false"));
				inputEl.value = (value === null || value === undefined) ? "" : (value ? "true" : "false");
				break;
			case "datetime":
				inputEl = document.createElement("input");
				inputEl.type = "datetime-local";
				inputEl.value = toLocalInput(value, false);
				break;
			case "date":
				inputEl = document.createElement("input");
				inputEl.type = "date";
				inputEl.value = toLocalInput(value, true);
				break;
			case "money":
			case "int":
				inputEl = document.createElement("input");
				inputEl.type = "number";
				if (field.type === "money") { inputEl.step = "0.01"; }
				var num = value;
				if (num && typeof num === "object" && num.value !== undefined) { num = num.value; }
				inputEl.value = (num === null || num === undefined) ? "" : num;
				break;
			case "lookup":
				// Lookups without explicit targets (e.g. Owner) stay read-only.
				if (!field.targets || !field.targets.length) {
					var name = (value && value.primaryName) ? value.primaryName : "";
					wrap.appendChild(el('<div class="ro-value">' +
						(name ? '<span class="lookup-chip">' + esc(name) + "</span>" : '<span class="muted">\u2014</span>') +
						"</div>"));
					return { node: wrap, getValue: null, field: field };
				}
				return editableLookup(field, value, ctx, wrap);
			case "readonly":
				var display = value;
				if (field.options && value !== null && value !== undefined) { display = field.options[value] || value; }
				wrap.appendChild(el('<div class="ro-value">' + esc(display === null || display === undefined ? "\u2014" : display) + "</div>"));
				return { node: wrap, getValue: null };
			default: // text
				inputEl = document.createElement("input");
				inputEl.type = "text";
				inputEl.value = value === null || value === undefined ? "" : value;
		}

		wrap.appendChild(inputEl);

		return {
			node: wrap,
			getValue: function () {
				var v = inputEl.value;
				switch (field.type) {
					case "picklist":
						return v === "" ? null : parseInt(v, 10);
					case "boolean":
						return v === "" ? null : (v === "true");
					case "datetime":
					case "date":
						return v === "" ? null : new Date(v);
					case "money":
					case "int":
						return v === "" ? null : Number(v);
					default:
						return v === "" ? null : v;
				}
			},
			field: field,
			isEmpty: function () { return inputEl.value === ""; },
			setValue: function (v) { inputEl.value = (v === null || v === undefined) ? "" : v; }
		};
	}

	/* ---------------------------------------------------------------
	 * Editable lookup with an in-app record picker.
	 * `field.targets` lists the entities that can be associated.
	 * When an account is picked, the sibling "location" field is
	 * auto-filled from the account address (if still empty).
	 * --------------------------------------------------------------- */
	function composeLocation(p) {
		var parts = [];
		if (p.address1_line1) { parts.push(p.address1_line1); }
		if (p.address1_city) { parts.push(p.address1_city); }
		if (p.address1_postalcode) { parts.push(p.address1_postalcode); }
		if (!parts.length && p.address1_country) { parts.push(p.address1_country); }
		return parts.join(", ");
	}

	function refToPicked(value, defaultEntity) {
		if (!value) { return null; }
		var id = value.id || value.Id;
		if (!id) { return null; }
		return {
			entity: value.entityName || value.EntityName || defaultEntity,
			id: DataService.normalizeId(id),
			name: value.primaryName || value.PrimaryName || ""
		};
	}

	function editableLookup(field, value, ctx, wrap) {
		var picked = refToPicked(value, field.targets[0]);
		var lkWrap = el('<div class="lookup-edit"></div>');

		function prefillLocationFrom(sel) {
			if (!ctx || !ctx.editors || sel.entity !== "account") { return; }
			var locEd = ctx.editors.location;
			if (!locEd || !locEd.setValue) { return; }
			if (locEd.getValue && locEd.getValue()) { return; } // never overwrite a filled location
			DataService.loadRecord("account", sel.id,
				["address1_line1", "address1_city", "address1_postalcode", "address1_country", "address1_composite"],
				function (rec) {
					var p = (rec && rec.properties) || {};
					var loc = p.address1_composite || composeLocation(p);
					if (loc && locEd.setValue && !(locEd.getValue && locEd.getValue())) { locEd.setValue(loc); }
				}, function () { /* ignore — prefill is best-effort */ });
		}

		function openPick() {
			openLookupPicker(field.targets, function (sel) {
				picked = sel;
				renderLk();
				prefillLocationFrom(sel);
			});
		}

		function renderLk() {
			lkWrap.innerHTML = "";
		if (picked) {
			lkWrap.appendChild(el('<span class="lookup-chip lookup-chip-set">' + esc(picked.name || "(record)") + "</span>"));
			var change = el('<button type="button" class="lookup-btn">' + esc(I18N.t("lookup_change")) + '</button>');
			change.onclick = openPick;
			var clear = el('<button type="button" class="lookup-btn lookup-clear">' + esc(I18N.t("lookup_clear")) + '</button>');
			clear.onclick = function () { picked = null; renderLk(); };
			lkWrap.appendChild(change);
			lkWrap.appendChild(clear);
		} else {
			var choose = el('<button type="button" class="lookup-btn lookup-choose">' + esc(I18N.t("lookup_select")) + '</button>');
			choose.onclick = openPick;
			lkWrap.appendChild(choose);
		}
		}

		renderLk();
		wrap.appendChild(lkWrap);

		// auto-fill location on open when a new appointment is pre-associated to an account
		if (picked) { prefillLocationFrom(picked); }

		return {
			node: wrap,
			field: field,
			getValue: function () {
				if (!picked) { return null; }
				try { return new MobileCRM.Reference(picked.entity, picked.id, picked.name); }
				catch (e) { return null; }
			},
			isEmpty: function () { return !picked; }
		};
	}

	/* modal record picker — search within the given target entities */
	function openLookupPicker(targets, onSelect) {
		var activeTarget = targets[0];
	var overlay = el('<div class="picker-overlay"><div class="picker">' +
		'<div class="picker-hdr"><span class="picker-title">' + esc(I18N.t("picker_title")) + '</span>' +
		'<button type="button" class="picker-close" aria-label="Close">\u2715</button></div>' +
		'<div class="picker-targets"></div>' +
		'<div class="searchbar picker-search"><input type="text" placeholder="' + esc(I18N.t("picker_search")) + '" /></div>' +
		'<div class="picker-list"><div class="loading">' + esc(I18N.t("list_loading")) + '</div></div>' +
		"</div></div>");
		var targetsBar = overlay.querySelector(".picker-targets");
		var input = overlay.querySelector(".picker-search input");
		var listBox = overlay.querySelector(".picker-list");

		function close() {
			document.removeEventListener("keydown", onKey);
			if (overlay.parentNode) { overlay.parentNode.removeChild(overlay); }
		}
		function onKey(e) { if (e.key === "Escape") { close(); } }
		overlay.querySelector(".picker-close").onclick = close;
		overlay.onclick = function (e) { if (e.target === overlay) { close(); } };
		document.addEventListener("keydown", onKey);

		if (targets.length > 1) {
			targets.forEach(function (t) {
				var ecfg = AppConfig.entities[t];
				var chip = el('<button type="button" class="chip' + (t === activeTarget ? " active" : "") + '">' +
					esc(ecfg ? ecfg.singular : t) + "</button>");
				chip.onclick = function () {
					activeTarget = t;
					targetsBar.querySelectorAll(".chip").forEach(function (c) { c.classList.remove("active"); });
					chip.classList.add("active");
					load();
				};
				targetsBar.appendChild(chip);
			});
		} else {
			targetsBar.classList.add("hidden");
		}

		var debounce = null;
		input.oninput = function () {
			clearTimeout(debounce);
			debounce = setTimeout(load, 300);
		};

		function load() {
			var ecfg = AppConfig.entities[activeTarget];
			if (!ecfg) { listBox.innerHTML = '<div class="empty">Unknown entity.</div>'; return; }
		listBox.innerHTML = '<div class="loading">' + esc(I18N.t("list_loading")) + '</div>';
		DataService.fetchList(activeTarget, {
				columns: [ecfg.primaryField],
				idField: ecfg.idField,
				search: input.value.trim(),
				searchFields: ecfg.list.searchFields,
				orderBy: ecfg.primaryField,
				desc: false,
				page: 1,
				pageSize: 30
			}, function (rows) {
				listBox.innerHTML = "";
				if (!rows.length) { listBox.appendChild(el('<div class="empty">' + esc(I18N.t("picker_no_records")) + '</div>')); return; }
				rows.forEach(function (r) {
					var p = r.properties;
					var name = p[ecfg.primaryField] || "(untitled)";
					var rid = DataService.normalizeId(r.id || p[ecfg.idField]);
					var row = el('<div class="list-row picker-row"><div class="row-body"><div class="row-title">' +
						esc(name) + "</div></div></div>");
					row.insertBefore(iconBox("row-icon", ecfg.color, ecfg.tint, ecfg.icon), row.firstChild);
					row.onclick = function () {
						if (!rid) { return; }
						onSelect({ entity: activeTarget, id: rid, name: name });
						close();
					};
					listBox.appendChild(row);
				});
		}, function (err) {
			listBox.innerHTML = '<div class="empty">' + esc(I18N.t("picker_failed")) + ' ' + esc(err) + "</div>";
		});
	}

	document.body.appendChild(overlay);
		load();
	}

	/* =========================================================
	 * UPSELL — Resco platform cross-sell screen
	 * ========================================================= */
	function openExternal(url) {
		try {
			if (typeof MobileCRM !== "undefined" && MobileCRM.Application && MobileCRM.Application.openUrl) {
				MobileCRM.Application.openUrl(url);
				return;
			}
		} catch (e) { /* fall through */ }
		window.open(url, "_blank");
	}

	function renderUpsell() {
		var cfg = AppConfig.upsell;
		$title.textContent = I18N.t("ups_title");
		$main.innerHTML = "";

		// hero pitch
		var hero = el('<div class="ups-hero">' +
			'<div class="ups-kicker"><span class="ups-kicker-ico"></span>Resco Mobile Platform</div>' +
			'<div class="ups-title">' + esc(I18N.t("ups_hero_title")) + "</div>" +
			'<div class="ups-text">' + esc(I18N.t("ups_hero_text")) + "</div>" +
			'<button class="ups-cta">' + esc(I18N.t("ups_cta")) + '</button></div>');
		hero.querySelector(".ups-kicker-ico").innerHTML = AppConfig.icons.spark;
		hero.querySelector(".ups-cta").onclick = function () { openExternal(cfg.url); };
		$main.appendChild(hero);

		// value points
		var grid = el('<div class="ups-points"></div>');
		cfg.points.forEach(function (pt) {
			var node = el('<div class="ups-point"><div class="ups-point-ico"></div>' +
				'<div><div class="ups-point-title">' + esc(pt.title) + "</div>" +
				'<div class="ups-point-text">' + esc(pt.text) + "</div></div></div>");
			node.querySelector(".ups-point-ico").innerHTML = pt.icon;
			grid.appendChild(node);
		});
		$main.appendChild(grid);

		// embedded platform overview
		var frameCard = el('<div class="ups-frame-card">' +
			'<div class="ups-frame-hdr"><span>' + esc(I18N.t("ups_platform_hdr")) + '</span>' +
			'<button class="card-add">' + esc(I18N.t("ups_open_browser")) + '</button></div>' +
			'<div class="ups-frame-wrap"><div class="loading">' + esc(I18N.t("ups_loading_iframe")) + '</div></div></div>');
		frameCard.querySelector(".card-add").onclick = function () { openExternal(cfg.url); };
		$main.appendChild(frameCard);

		var wrap = frameCard.querySelector(".ups-frame-wrap");
		var iframe = document.createElement("iframe");
		iframe.className = "ups-frame";
		iframe.setAttribute("sandbox", "allow-scripts allow-same-origin allow-popups");
		iframe.onload = function () {
			var ld = wrap.querySelector(".loading");
			if (ld) { ld.remove(); }
		};
		iframe.src = cfg.url;
		wrap.appendChild(iframe);

		// fallback hint if the site refuses to be embedded
		setTimeout(function () {
			var ld = wrap.querySelector(".loading");
			if (ld) { ld.innerHTML = I18N.t("ups_iframe_fallback"); }
		}, 6000);
	}

	function renderForm(entityName, id) {
		var cfg = AppConfig.entities[entityName];
		if (!cfg) { navigate("#/home"); return; }
		$title.textContent = (id ? "" : I18N.t("form_new_prefix")) + cfg.singular;
		$main.innerHTML = '<div class="loading">' + esc(I18N.t("list_loading")) + '</div>';

		// consume prefill (quick-add from account form)
		var prefill = null;
		if (!id && newRecordPrefill && newRecordPrefill.entity === entityName) {
			prefill = newRecordPrefill.props;
		}
		newRecordPrefill = null;

		function draw(record) {
			var props = record ? record.properties : (prefill || {});
			$main.innerHTML = "";
			var editors = [];

			// record header banner
			if (record) {
				var banner = el('<div class="rec-banner"><div><div class="rec-name">' +
					esc(props[cfg.primaryField] || cfg.singular) + '</div><div class="rec-type">' +
					esc(cfg.singular) + "</div></div></div>");
				banner.insertBefore(iconBox("rec-icon", "#fff", cfg.color, cfg.icon), banner.firstChild);
				$main.appendChild(banner);
			}

			// AI Executive Summary — account form only, existing records
			if (record && entityName === "account" && typeof AISummary !== "undefined") {
				AISummary.mount($main, id, props[cfg.primaryField] || "");
			}

			var ctx = { entityName: entityName, editors: {} };
			cfg.form.sections.forEach(function (section) {
				var fields = section.pipeline ? buildPipelineFields() : section.fields;
				if (!fields.length) { return; }
				var card = el('<div class="form-section"><div class="card"><h2>' + esc(section.label) + "</h2></div></div>");
				var inner = card.querySelector(".card");
				fields.forEach(function (f) {
					var ed = fieldEditor(f, props[f.name], ctx);
					inner.appendChild(ed.node);
					ctx.editors[f.name] = ed;
					if (ed.getValue) { editors.push(ed); }
				});
				$main.appendChild(card);
			});

		var saveBtn = el('<button class="btn-primary">' + esc(I18N.t("btn_save")) + '</button>');
		saveBtn.onclick = function () {
			for (var i = 0; i < editors.length; i++) {
				if (editors[i].field.required && editors[i].isEmpty()) {
					alert(I18N.t("form_required") + editors[i].field.label);
					return;
				}
			}
			var changes = {};
			// carry lookup prefill (e.g. regarding account) into the create
			if (prefill) {
				for (var key in prefill) {
					if (prefill.hasOwnProperty(key)) { changes[key] = prefill[key]; }
				}
			}
			editors.forEach(function (ed) {
				changes[ed.field.name] = ed.getValue();
			});

			// entity-level cross-field validation (e.g. start <= end) — catch bad data
			// before it ever reaches sync, where the server would only reject it later.
			if (cfg.form.validate) {
				var merged = {};
				for (var pk in props) { if (props.hasOwnProperty(pk)) { merged[pk] = props[pk]; } }
				for (var ck in changes) { if (changes.hasOwnProperty(ck)) { merged[ck] = changes[ck]; } }
				var errKey = cfg.form.validate(merged);
				if (errKey) { alert(I18N.t(errKey)); return; }
			}

			saveBtn.disabled = true;
			saveBtn.textContent = I18N.t("btn_saving");
			DataService.saveRecord(entityName, id, changes, function () {
				history.back();
			}, function (err) {
				saveBtn.disabled = false;
				saveBtn.textContent = I18N.t("btn_save");
				alert(I18N.t("form_save_failed") + err);
			});
		};
			$main.appendChild(saveBtn);

			if (id && cfg.form.showTimeline) {
				drawAccountRelated(id, props[cfg.primaryField] || "");
			}
		}

		if (id) {
			DataService.loadRecord(entityName, id, formFieldNames(cfg), draw, function (err) {
				$main.innerHTML = '<div class="empty">' + esc(I18N.t("form_load_failed")) + '<br><small>' + esc(err) + "</small></div>";
			});
		} else {
			draw(null);
		}
	}

	/* =========================================================
	 * SETTINGS — BYO API key, theme, language
	 * ========================================================= */
	function renderSettings() {
		$title.textContent = I18N.t("settings_title");
		$main.innerHTML = "";
		$back.classList.remove("hidden");
		$back.onclick = function () { history.back(); };

		var prefs = AppSettings.get();

		// ── AI API Key ──────────────────────────────────────────
		var keyCard = el('<div class="form-section"><div class="card">' +
			'<h2>' + esc(I18N.t("settings_ai_key_label")) + '</h2>' +
			'<div class="form-field">' +
			'<input type="password" id="set-api-key" class="set-input" autocomplete="off" ' +
			'placeholder="' + esc(I18N.t("settings_ai_key_placeholder")) + '" value="' + esc(prefs.apiKey) + '" />' +
			'<div class="set-hint">' + esc(I18N.t("settings_ai_key_hint")) + '</div>' +
			'</div></div></div>');
		$main.appendChild(keyCard);

		// ── Theme ───────────────────────────────────────────────
		var themeCard = el('<div class="form-section"><div class="card">' +
			'<h2>' + esc(I18N.t("settings_theme_label")) + '</h2>' +
			'<div class="set-seg" id="set-theme">' +
			'<button class="set-opt' + (prefs.theme === "light" ? " active" : "") + '" data-val="light">' + esc(I18N.t("settings_theme_light")) + '</button>' +
			'<button class="set-opt' + (prefs.theme === "dark" ? " active" : "") + '" data-val="dark">' + esc(I18N.t("settings_theme_dark")) + '</button>' +
			'</div></div></div>');
		themeCard.querySelectorAll(".set-opt").forEach(function (btn) {
			btn.onclick = function () {
				themeCard.querySelectorAll(".set-opt").forEach(function (b) { b.classList.remove("active"); });
				btn.classList.add("active");
				AppSettings.set({ theme: btn.getAttribute("data-val") });
			};
		});
		$main.appendChild(themeCard);

		// ── Language ────────────────────────────────────────────
		var langCard = el('<div class="form-section"><div class="card">' +
			'<h2>' + esc(I18N.t("settings_lang_label")) + '</h2>' +
			'<div class="set-seg" id="set-lang">' +
			'<button class="set-opt' + (prefs.lang === "en" ? " active" : "") + '" data-val="en">ENU</button>' +
			'<button class="set-opt' + (prefs.lang === "de" ? " active" : "") + '" data-val="de">GER</button>' +
			'<button class="set-opt' + (prefs.lang === "es" ? " active" : "") + '" data-val="es">ESP</button>' +
			'<button class="set-opt' + (prefs.lang === "ja" ? " active" : "") + '" data-val="ja">JPN</button>' +
			'</div></div></div>');
		langCard.querySelectorAll(".set-opt").forEach(function (btn) {
			btn.onclick = function () {
				langCard.querySelectorAll(".set-opt").forEach(function (b) { b.classList.remove("active"); });
				btn.classList.add("active");
				AppSettings.set({ lang: btn.getAttribute("data-val") });
				// rebuild nav labels immediately
				buildNav();
				updateNav(parseHash());
			};
		});
		$main.appendChild(langCard);

		// ── Switch App / Organization ────────────────────────────
		var switchAppCard = el('<div class="form-section"><div class="card">' +
			'<h2>' + esc(I18N.t("settings_switch_app_label")) + '</h2>' +
			'<div class="set-hint">' + esc(I18N.t("settings_switch_app_hint")) + '</div>' +
			'<button type="button" class="btn-secondary" id="set-switch-app" style="margin-top:10px;">' + esc(I18N.t("settings_switch_app_btn")) + '</button>' +
			'</div></div>');
		switchAppCard.querySelector("#set-switch-app").onclick = function () {
			try {
				if (typeof MobileCRM !== "undefined" && MobileCRM.UI && MobileCRM.UI.HomeForm && typeof MobileCRM.UI.HomeForm.openHomeItemAsync === "function") {
					// Our home screen is a UI Replacement iframe, so the classic native
					// home form (which hosts the Setup screen) is currently hidden.
					// Reveal it first, otherwise Setup has nothing to open into.
					if (typeof MobileCRM.UI.HomeForm.hideUIReplacement === "function") {
						try { MobileCRM.UI.HomeForm.hideUIReplacement(); } catch (e2) { /* ignore */ }
					}
					MobileCRM.UI.HomeForm.openHomeItemAsync("@Setup", function (msg) { alert(msg); });
				} else {
					alert(I18N.t("settings_switch_app_unavailable"));
				}
			} catch (e) { alert(I18N.t("settings_switch_app_unavailable")); }
		};
		$main.appendChild(switchAppCard);

		// ── Save button ─────────────────────────────────────────
		var saveBtn = el('<button class="btn-primary">' + esc(I18N.t("btn_save")) + '</button>');
		saveBtn.onclick = function () {
			var apiKey = keyCard.querySelector("#set-api-key").value.trim();
			var theme = (themeCard.querySelector(".set-opt.active") || {}).getAttribute("data-val") || prefs.theme;
			var lang = (langCard.querySelector(".set-opt.active") || {}).getAttribute("data-val") || prefs.lang;
			AppSettings.set({ apiKey: apiKey, theme: theme, lang: lang });
			buildNav(); updateNav(parseHash());
			saveBtn.textContent = esc(I18N.t("settings_saved"));
			setTimeout(function () { saveBtn.textContent = I18N.t("btn_save"); }, 2000);
		};
		$main.appendChild(saveBtn);
	}

	/* quick-add helper: navigate to a new-record form with prefilled lookup */
	function quickAdd(entityName, props) {
		newRecordPrefill = { entity: entityName, props: props };
		navigate("#/form/" + entityName);
	}

	function drawAccountRelated(accountId, accountName) {
		var accountRef = null;
		try {
			accountRef = new MobileCRM.Reference("account", DataService.normalizeId(accountId), accountName);
		} catch (e) { /* out of bridge */ }

		var contactCfg = AppConfig.entities.contact;
	var cCard = el('<div class="card"><div class="card-hdr"><h2>' + esc(I18N.t("account_contacts_title")) + '</h2>' +
		'<button class="card-add">' + esc(I18N.t("account_add_contact")) + '</button></div><div class="loading">' + esc(I18N.t("list_loading")) + '</div></div>');
	cCard.querySelector(".card-add").onclick = function () {
		quickAdd("contact", { parentcustomerid: accountRef });
	};
	$main.appendChild(cCard);
	DataService.fetchRelatedContacts(accountId, function (rows) {
		var box = cCard.querySelector(".loading");
		if (!rows.length) { box.outerHTML = '<div class="empty pad-s">' + esc(I18N.t("account_no_contacts")) + '</div>'; return; }
			var holder = document.createElement("div");
			rows.forEach(function (r) {
				var p = r.properties;
				var rid = r.id || p.contactid;
				var item = el('<div class="timeline-item">' +
					'<div class="tl-body"><div class="tl-title">' + esc(p.fullname || "") + "</div>" +
					'<div class="tl-sub">' + esc(p.jobtitle || p.emailaddress1 || "") + "</div></div></div>");
				item.insertBefore(iconBox("tl-icon", contactCfg.color, contactCfg.tint, contactCfg.icon), item.firstChild);
				item.onclick = function () {
					if (rid) { navigate("#/form/contact/" + DataService.normalizeId(rid)); }
				};
				holder.appendChild(item);
			});
			box.parentNode.replaceChild(holder, box);
		});

	var tCard = el('<div class="card"><div class="card-hdr"><h2>' + esc(I18N.t("account_timeline_title")) + '</h2>' +
		'<div class="card-actions">' +
		'<button class="card-add" data-e="task">' + esc(I18N.t("account_add_task")) + '</button>' +
		'<button class="card-add" data-e="phonecall">' + esc(I18N.t("account_add_call")) + '</button>' +
		'<button class="card-add" data-e="appointment">' + esc(I18N.t("account_add_appt")) + '</button>' +
		"</div></div>" +
		'<div class="loading">' + esc(I18N.t("list_loading")) + '</div></div>');
	tCard.querySelectorAll(".card-add").forEach(function (btn) {
		btn.onclick = function () {
			quickAdd(btn.getAttribute("data-e"), { regardingobjectid: accountRef });
		};
	});
	$main.appendChild(tCard);
	DataService.fetchTimeline(accountId, function (items) {
		var box = tCard.querySelector(".loading");
		if (!items.length) { box.outerHTML = '<div class="empty pad-s">' + esc(I18N.t("account_no_activities")) + '</div>'; return; }
			var holder = document.createElement("div");
			items.forEach(function (it) {
				var node = el('<div class="timeline-item">' +
					'<div class="tl-body"><div class="tl-title">' + esc(it.title) + "</div>" +
					'<div class="tl-sub">' + esc(it.subtitle) + "</div></div>" +
					'<div class="tl-date">' + esc(fmt.date(it.date)) + "</div></div>");
				node.insertBefore(iconBox("tl-icon", it.color, it.tint, it.icon), node.firstChild);
				node.onclick = function () {
					if (it.id) { navigate("#/form/" + it.entity + "/" + DataService.normalizeId(it.id)); }
				};
				holder.appendChild(node);
			});
			box.parentNode.replaceChild(holder, box);
		});
	}

	/* ---------------- boot ---------------- */
	document.addEventListener("DOMContentLoaded", function () {
		$main = document.getElementById("app-main");
		$title = document.getElementById("app-title");
		$back = document.getElementById("btn-back");
		$new = document.getElementById("btn-new");
		$sync = document.getElementById("btn-sync");
		$settings = document.getElementById("btn-settings");
		$sync.innerHTML = AppConfig.icons.sync;
		$settings.innerHTML = AppConfig.icons.gear;

		// apply persisted theme + locale before first render
		AppSettings.init();

		$back.onclick = function () { history.back(); };
		buildNav();

		// react to the native sync completion so the icon stops spinning
		// and the home dashboard reflects freshly synced data
		try {
			if (typeof MobileCRM !== "undefined" && MobileCRM.Application && MobileCRM.Application.onSyncFinished) {
				MobileCRM.Application.onSyncFinished(function () {
					resetSyncButton();
					var parts = parseHash();
					if (parts[0] === "home" || !parts[0]) { renderHome(); }
				});
			}
		} catch (e) { /* out of bridge / older JSBridge version */ }

		window.addEventListener("hashchange", render);
		// Always land on the menu (home) when the app opens.
		if (!location.hash || location.hash === "#") { location.hash = "#/home"; }
		render();
	});

	// expose shared helpers for calendar module
	window.AppShared = { fmt: fmt, esc: esc, el: el, navigate: navigate, iconBox: iconBox };
})();
