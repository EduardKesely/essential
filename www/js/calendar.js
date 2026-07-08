/* =========================================================================
 * Sales CRM UI Replacement — Calendar component (mobile-first)
 * Views: agenda | day | week | month
 * Data source: appointment (scheduledstart / scheduledend / subject / location)
 * Route: #/calendar/{view}/{yyyy-mm-dd}
 * Mobile UX: segmented view switcher, swipe left/right to change period,
 * horizontal date strip in day view, "now" indicator, touch-sized targets.
 *
 * Internal navigation (tabs, prev/next, today, swipe, date taps) never
 * triggers a full app re-render — it only swaps the content pane in place
 * (like a native calendar screen) and syncs the URL via replaceState so
 * the browser/back-button state stays correct without any extra teardown
 * or flicker. Only entering/leaving the Calendar screen goes through the
 * app router.
 * ========================================================================= */
var CalendarView = (function () {
	"use strict";

	var VIEWS = ["agenda", "day", "week", "month"];

	function dowLabels() {
		var locale = I18N.locale();
		var result = [];
		for (var i = 1; i <= 7; i++) {
			var d = new Date(2024, 0, i); // 1 Jan 2024 = Monday
			result.push(d.toLocaleDateString(locale, { weekday: "short" }));
		}
		return result;
	}

	/* mounted chrome state — persists across in-calendar navigation */
	var state = {
		mounted: false,
		$main: null, $title: null,
		tabsEl: null, toolbarEl: null, contentHolder: null,
		view: "agenda", anchor: new Date(),
		requestSeq: 0
	};

	function pad(n) { return n < 10 ? "0" + n : "" + n; }
	function toKey(d) { return d.getFullYear() + "-" + pad(d.getMonth() + 1) + "-" + pad(d.getDate()); }
	function parseKey(s) {
		if (!s) { return new Date(); }
		var m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(s);
		if (!m) { return new Date(); }
		return new Date(+m[1], +m[2] - 1, +m[3]);
	}
	function startOfDay(d) { return new Date(d.getFullYear(), d.getMonth(), d.getDate()); }
	function addDays(d, n) { var x = new Date(d); x.setDate(x.getDate() + n); return x; }
	function startOfWeek(d) { // Monday-based
		var x = startOfDay(d);
		var day = (x.getDay() + 6) % 7;
		return addDays(x, -day);
	}
	function sameDay(a, b) {
		return a.getFullYear() === b.getFullYear() && a.getMonth() === b.getMonth() && a.getDate() === b.getDate();
	}
	function monthLabel(d) {
		return d.toLocaleDateString(I18N.locale(), { month: "long", year: "numeric" });
	}
	function durationLabel(start, end) {
		if (!start || !end) { return ""; }
		var a = new Date(start), b = new Date(end);
		if (isNaN(a.getTime()) || isNaN(b.getTime()) || b <= a) { return ""; }
		var mins = Math.round((b - a) / 60000);
		if (mins < 60) { return mins + " min"; }
		var h = Math.floor(mins / 60), m = mins % 60;
		return m ? h + "h " + m + "m" : h + "h";
	}

	/* range for the current view (from inclusive, to exclusive) */
	function viewRange(view, anchor) {
		var from, to;
		switch (view) {
			case "day":
				from = startOfDay(anchor); to = addDays(from, 1); break;
			case "week":
				from = startOfWeek(anchor); to = addDays(from, 7); break;
			case "month":
				var first = new Date(anchor.getFullYear(), anchor.getMonth(), 1);
				from = startOfWeek(first);
				to = addDays(from, 42); // 6 weeks grid
				break;
			default: // agenda: next 30 days
				from = startOfDay(anchor); to = addDays(from, 30);
		}
		return { from: from, to: to };
	}

	function shift(view, anchor, dir) {
		switch (view) {
			case "day": return addDays(anchor, dir);
			case "week": return addDays(anchor, dir * 7);
			case "month": return new Date(anchor.getFullYear(), anchor.getMonth() + dir, 1);
			default: return addDays(anchor, dir * 30);
		}
	}

	function titleFor(view, anchor) {
		var locale = I18N.locale();
		switch (view) {
			case "day":
				return anchor.toLocaleDateString(locale, { month: "long", year: "numeric" });
			case "week":
				var f = startOfWeek(anchor), t = addDays(f, 6);
				return f.toLocaleDateString(locale, { day: "numeric", month: "short" }) + " \u2013 " +
					t.toLocaleDateString(locale, { day: "numeric", month: "short" });
			case "month":
				return monthLabel(anchor);
			default:
				return I18N.t("cal_next30");
		}
	}

	/* group events by yyyy-mm-dd */
	function groupByDay(events) {
		var map = {};
		events.forEach(function (e) {
			var d = e.properties.scheduledstart ? new Date(e.properties.scheduledstart) : null;
			if (!d || isNaN(d.getTime())) { return; }
			var k = toKey(d);
			(map[k] = map[k] || []).push(e);
		});
		return map;
	}

	function openEvent(id) {
		AppShared.navigate("#/form/appointment/" + id);
	}

	function evtNode(e, showTime) {
		var S = AppShared;
		var p = e.properties;
		var node = S.el('<div class="evt">' +
			(showTime ? '<div class="evt-time">' + S.esc(S.fmt.time(p.scheduledstart)) + "</div>" : "") +
			'<div class="evt-title">' + S.esc(p.subject || I18N.t("cal_no_subject")) + "</div></div>");
		node.onclick = function (ev) { ev.stopPropagation(); openEvent(e.id); };
		return node;
	}

	/* ---------------- view renderers ---------------- */

	function agendaItemNode(e) {
		var S = AppShared;
		var p = e.properties;
		var dur = durationLabel(p.scheduledstart, p.scheduledend);
		var item = S.el('<div class="agenda-item">' +
			'<div class="agenda-time">' + S.esc(S.fmt.time(p.scheduledstart)) +
			(dur ? "<small>" + S.esc(dur) + "</small>" : "") + "</div>" +
			'<div class="agenda-body"><div class="agenda-title">' + S.esc(p.subject || I18N.t("cal_no_subject")) + "</div>" +
			'<div class="agenda-loc">' + S.esc(p.location || (p.regardingobjectid && p.regardingobjectid.primaryName) || "") + "</div></div></div>");
		item.onclick = function () { openEvent(e.id); };
		return item;
	}

	function renderAgenda(box, events, anchor) {
		var S = AppShared;
		var locale = I18N.locale();
		if (!events.length) {
			box.appendChild(S.el('<div class="empty">' + S.esc(I18N.t("cal_no_agenda")) + '<br><small>' + S.esc(I18N.t("cal_no_agenda_hint")) + '</small></div>'));
			return;
		}
		var byDay = groupByDay(events);
		Object.keys(byDay).sort().forEach(function (k) {
			var d = parseKey(k);
			var isToday = sameDay(d, new Date());
			var dowShort = d.toLocaleDateString(locale, { weekday: "short" });
			var lblLong = d.toLocaleDateString(locale, { weekday: "long", day: "numeric", month: "long" });

			var group = S.el('<div class="agenda-day' + (isToday ? " today" : "") + '">' +
				'<div class="agenda-datebox"><span class="ad-dow">' + S.esc(dowShort) + "</span>" +
				'<span class="ad-num">' + d.getDate() + "</span></div>" +
				'<div class="agenda-events"><div class="agenda-day-lbl">' +
				(isToday ? "<b>" + S.esc(I18N.t("cal_today")) + "</b> \u00B7 " : "") + S.esc(lblLong) + "</div></div></div>");
			var evBox = group.querySelector(".agenda-events");
			group.querySelector(".agenda-datebox").onclick = function () {
				goTo("day", d, 0, true);
			};
			byDay[k].forEach(function (e) { evBox.appendChild(agendaItemNode(e)); });
			box.appendChild(group);
		});
	}

	/* horizontal date strip for day view */
	function buildDateStrip(anchor, byDay) {
		var S = AppShared;
		var DOW = dowLabels();
		var strip = S.el('<div class="date-strip"></div>');
		var from = addDays(startOfDay(anchor), -3);
		var selectedNode = null;
		for (var i = 0; i < 15; i++) {
			var d = addDays(from, i);
			var k = toKey(d);
			var isSel = sameDay(d, anchor);
			var isToday = sameDay(d, new Date());
			var hasEvt = byDay && byDay[k] && byDay[k].length;
			var cell = S.el('<button class="ds-day' + (isSel ? " selected" : "") + (isToday ? " today" : "") + '">' +
				'<span class="ds-dow">' + S.esc(DOW[(d.getDay() + 6) % 7]) + "</span>" +
				'<span class="ds-num">' + d.getDate() + "</span>" +
				(hasEvt ? '<span class="ds-dot"></span>' : "") + "</button>");
			(function (dd) {
				cell.onclick = function () { goTo("day", dd, 0, true); };
			})(d);
			if (isSel) { selectedNode = cell; }
			strip.appendChild(cell);
		}
		// center selected day once attached
		setTimeout(function () {
			if (selectedNode && strip.scrollTo) {
				strip.scrollTo({ left: selectedNode.offsetLeft - strip.clientWidth / 2 + selectedNode.clientWidth / 2 });
			}
		}, 0);
		return strip;
	}

	function renderDay(box, events, anchor) {
		var S = AppShared;
		box.appendChild(buildDateStrip(anchor, groupByDay(events)));

		if (!events.length) {
			box.appendChild(S.el('<div class="empty">' + S.esc(I18N.t("cal_no_day")) + '<br><small>' + S.esc(I18N.t("cal_no_day_hint")) + '</small></div>'));
			return;
		}

		var byHour = {};
		events.forEach(function (e) {
			var d = new Date(e.properties.scheduledstart);
			if (isNaN(d.getTime())) { return; }
			var h = d.getHours();
			(byHour[h] = byHour[h] || []).push(e);
		});
		var wrap = S.el('<div class="grid-wrap"></div>');
		var HOUR_FROM = 6, HOUR_TO = 21;
		for (var h = HOUR_FROM; h <= HOUR_TO; h++) {
			var row = S.el('<div class="hour-row"><div class="hour-label">' + pad(h) + ':00</div>' +
				'<div class="hour-cell"></div></div>');
			var cell = row.querySelector(".hour-cell");
			(byHour[h] || []).forEach(function (e) { cell.appendChild(evtNode(e, true)); });
			wrap.appendChild(row);
		}
		// events outside 6-21 range
		var outside = events.filter(function (e) {
			var d = new Date(e.properties.scheduledstart);
			return !isNaN(d.getTime()) && (d.getHours() < HOUR_FROM || d.getHours() > HOUR_TO);
		});
		if (outside.length) {
			var row2 = S.el('<div class="hour-row"><div class="hour-label">' + S.esc(I18N.t("cal_other_time")) + '</div><div class="hour-cell"></div></div>');
			var c2 = row2.querySelector(".hour-cell");
			outside.forEach(function (e) { c2.appendChild(evtNode(e, true)); });
			wrap.appendChild(row2);
		}

		// "now" line when viewing today within visible hours
		var now = new Date();
		if (sameDay(now, anchor) && now.getHours() >= HOUR_FROM && now.getHours() <= HOUR_TO) {
			var rows = wrap.querySelectorAll(".hour-row");
			var idx = now.getHours() - HOUR_FROM;
			var target = rows[idx];
			if (target) {
				var line = S.el('<div class="now-line"></div>');
				line.style.top = Math.round(now.getMinutes() / 60 * 100) + "%";
				target.appendChild(line);
				setTimeout(function () {
					try { target.scrollIntoView({ block: "center" }); } catch (e) { /* noop */ }
				}, 0);
			}
		}
		box.appendChild(wrap);
	}

	function renderWeek(box, events, anchor) {
		var S = AppShared;
		var DOW = dowLabels();
		var from = startOfWeek(anchor);
		var byDay = groupByDay(events);
		var wrap = S.el('<div class="grid-wrap grid-scroll"></div>');
		var cols = S.el('<div class="day-cols"></div>');
		for (var i = 0; i < 7; i++) {
			var d = addDays(from, i);
			var isToday = sameDay(d, new Date());
			var dayEvents = byDay[toKey(d)] || [];
			var col = S.el('<div class="day-col">' +
				'<div class="day-col-hdr' + (isToday ? " today" : "") + '">' +
				S.esc(DOW[i]) + " " + d.getDate() +
				(dayEvents.length ? " \u00B7 " + dayEvents.length : "") + "</div></div>");
			if (!dayEvents.length) {
				col.appendChild(S.el('<div style="padding:10px 6px;color:var(--text-3);font-size:11px;text-align:center">\u2014</div>'));
			} else {
				dayEvents.forEach(function (e) { col.appendChild(evtNode(e, true)); });
			}
			(function (dd) {
				col.querySelector(".day-col-hdr").onclick = function () { goTo("day", dd, 0, true); };
			})(d);
			cols.appendChild(col);
		}
		wrap.appendChild(cols);
		box.appendChild(wrap);
	}

	function renderMonth(box, events, anchor) {
		var S = AppShared;
		var DOW = dowLabels();
		var byDay = groupByDay(events);
		var first = new Date(anchor.getFullYear(), anchor.getMonth(), 1);
		var gridStart = startOfWeek(first);
		var grid = S.el('<div class="month-grid"></div>');
		DOW.forEach(function (n) { grid.appendChild(S.el('<div class="month-dow">' + S.esc(n) + "</div>")); });
		for (var i = 0; i < 42; i++) {
			var d = addDays(gridStart, i);
			var inMonth = d.getMonth() === anchor.getMonth();
			var isToday = sameDay(d, new Date());
			var dayEvents = byDay[toKey(d)] || [];
			var dots = "";
			var maxDots = Math.min(dayEvents.length, 4);
			for (var j = 0; j < maxDots; j++) { dots += '<span class="month-dot"></span>'; }
			if (dayEvents.length > 4) { dots += '<span class="month-more">+' + (dayEvents.length - 4) + "</span>"; }
			var cell = S.el('<div class="month-cell' + (inMonth ? "" : " other") + (isToday ? " today" : "") + '">' +
				'<span class="month-daynum">' + d.getDate() + "</span>" +
				'<div class="month-dots">' + dots + "</div></div>");
			(function (dd) {
				cell.onclick = function () { goTo("day", dd, 0, true); };
			})(d);
			grid.appendChild(cell);
		}
		box.appendChild(grid);
	}

	/* ---------------- swipe: content stays anchored, flick changes period ----------------
	 * The content never follows the finger — no transform/opacity is applied
	 * during the gesture, so the screen feels solidly anchored like every
	 * other screen in the app. A decisive horizontal flick (fast + mostly
	 * horizontal) fires prev/next on release; only the incoming content
	 * plays its slide-in animation. */
	function attachSwipe(node, view, anchor) {
		var x0 = null, y0 = null, t0 = 0;
		var THRESHOLD = 70;      // min horizontal travel (px)
		var MAX_TIME = 600;      // max gesture duration (ms) — must be a flick, not a slow drag
		var H_RATIO = 1.6;       // horizontal must dominate vertical by this factor

		node.addEventListener("touchstart", function (ev) {
			// ignore gestures starting on nested horizontal scrollers
			// (day date-strip, week grid) — those scroll natively
			if (ev.target.closest && ev.target.closest(".date-strip, .grid-scroll")) {
				x0 = null; return;
			}
			if (ev.touches.length !== 1) { x0 = null; return; }
			x0 = ev.touches[0].clientX;
			y0 = ev.touches[0].clientY;
			t0 = Date.now();
		}, { passive: true });

		node.addEventListener("touchend", function (ev) {
			if (x0 === null || !ev.changedTouches || !ev.changedTouches.length) { x0 = null; return; }
			var dx = ev.changedTouches[0].clientX - x0;
			var dy = ev.changedTouches[0].clientY - y0;
			var dt = Date.now() - t0;
			x0 = null;
			if (dt > MAX_TIME) { return; }                          // too slow — not a flick
			if (Math.abs(dx) < THRESHOLD) { return; }               // too short
			if (Math.abs(dx) < Math.abs(dy) * H_RATIO) { return; }  // mostly vertical — it's a scroll
			var dir = dx < 0 ? 1 : -1; /* swipe left = next period */
			goTo(view, shift(view, anchor, dir), dir, true);
		}, { passive: true });

		node.addEventListener("touchcancel", function () { x0 = null; }, { passive: true });
	}

	/* ---------------- chrome (tabs + toolbar) built once per screen visit ---------------- */
	function buildChrome($main) {
		$main.innerHTML = "";

		var tabs = document.createElement("div");
		tabs.className = "cal-tabs";
		var tabKeys = { agenda: "cal_agenda", day: "cal_day", week: "cal_week", month: "cal_month" };
		VIEWS.forEach(function (v) {
			var tab = document.createElement("button");
			tab.className = "cal-tab";
			tab.type = "button";
			tab.textContent = I18N.t(tabKeys[v]);
			tab.onclick = function () { goTo(v, state.anchor, 0, true); };
			tabs.appendChild(tab);
		});
		$main.appendChild(tabs);

		var bar = document.createElement("div");
		bar.className = "cal-toolbar";
		bar.innerHTML =
			'<div class="cal-title"></div>' +
			'<button type="button" class="cal-today-btn">' + I18N.t("cal_today") + '</button>' +
			'<button type="button" class="cal-nav" aria-label="Previous">\u2039</button>' +
			'<button type="button" class="cal-nav" aria-label="Next">\u203A</button>';
		var navBtns = bar.querySelectorAll(".cal-nav");
		bar.querySelector(".cal-today-btn").onclick = function () { goTo(state.view, new Date(), 0, true); };
		navBtns[0].onclick = function () { goTo(state.view, shift(state.view, state.anchor, -1), -1, true); };
		navBtns[1].onclick = function () { goTo(state.view, shift(state.view, state.anchor, 1), 1, true); };
		$main.appendChild(bar);

		var holder = document.createElement("div");
		holder.className = "cal-content-holder";
		$main.appendChild(holder);

		state.tabsEl = tabs;
		state.toolbarEl = bar;
		state.contentHolder = holder;
		state.mounted = true;
	}

	/* apply current state.view/anchor to the mounted chrome and (re)load content */
	function goTo(view, anchor, animateDir, updateHash) {
		if (VIEWS.indexOf(view) < 0) { view = "agenda"; }
		state.view = view;
		state.anchor = anchor;

		if (updateHash) {
			try { history.replaceState(null, "", "#/calendar/" + view + "/" + toKey(anchor)); } catch (e) { /* noop */ }
		}

		Array.prototype.forEach.call(state.tabsEl.children, function (tab, i) {
			tab.classList.toggle("active", VIEWS[i] === view);
		});
		state.toolbarEl.querySelector(".cal-title").textContent = titleFor(view, anchor);
		if (state.$title) { state.$title.textContent = I18N.t("entity_calendar"); }

		loadContent(animateDir);
	}

	function loadContent(animateDir) {
		var view = state.view, anchor = state.anchor;
		var range = viewRange(view, anchor);
		var seq = ++state.requestSeq;
		var holder = state.contentHolder;

		if (!holder.firstChild) {
			holder.appendChild(AppShared.el('<div class="loading">' + AppShared.esc(I18N.t("cal_loading")) + '</div>'));
		}

		DataService.fetchAppointmentsRange(range.from, range.to, function (events) {
			if (seq !== state.requestSeq) { return; } // a newer request has since superseded this one
			var content = document.createElement("div");
			content.className = "cal-swipe" +
				(animateDir === 1 ? " cal-in-right" : animateDir === -1 ? " cal-in-left" : "");
			switch (view) {
				case "day": renderDay(content, events, anchor); break;
				case "week": renderWeek(content, events, anchor); break;
				case "month": renderMonth(content, events, anchor); break;
				default: renderAgenda(content, events, anchor);
			}
			attachSwipe(content, view, anchor);
			holder.innerHTML = "";
			holder.appendChild(content);
		}, function (err) {
			if (seq !== state.requestSeq) { return; }
			holder.innerHTML = '<div class="empty">' + AppShared.esc(I18N.t("cal_failed")) + AppShared.esc(String(err)) + "</div>";
		});
	}

	/* ---------------- main entry — called by the app router ---------------- */
	function render($main, $title, view, dateKey) {
		if (VIEWS.indexOf(view) < 0) { view = "agenda"; }
		var anchor = parseKey(dateKey);
		var alreadyMounted = state.mounted && state.$main === $main && $main.contains(state.tabsEl);

		state.$main = $main;
		state.$title = $title;
		$title.textContent = I18N.t("entity_calendar");

		if (!alreadyMounted) { buildChrome($main); }
		goTo(view, anchor, 0, false);
	}

	return { render: render };
})();
