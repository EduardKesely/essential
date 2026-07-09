/* =========================================================================
 * Sales CRM UI Replacement — Data layer
 * Thin wrapper over MobileCRM.FetchXml / MobileCRM.DynamicEntity.
 * All methods are asynchronous (callback based) per JSBridge design.
 * ========================================================================= */
var DataService = (function () {
	"use strict";

	var inBridge = typeof MobileCRM !== "undefined" && MobileCRM.bridge;

	function reportError(err) {
		try {
			if (inBridge) { MobileCRM.bridge.alert("Error: " + err); }
			else if (window.console) { console.error(err); }
		} catch (e) { /* noop */ }
	}

	function normalizeId(id) {
		return String(id || "").replace(/[{}]/g, "").toLowerCase();
	}

	/* ---------------------------------------------------------------
	 * fetchList — generic list query with search + paging.
	 * opts: {
	 *   columns: [..], idField: "accountid",
	 *   search: "text", searchFields: [..],
	 *   orderBy: "field", desc: bool, page: 1-based, pageSize: n,
	 *   conditions: [{ field, op, value }]   // AND-ed
	 * }
	 * cb(entities[]), errCb(err)
	 * IMPORTANT: the primary key attribute (idField) is always added so
	 * every returned DynamicEntity carries a usable record id.
	 * --------------------------------------------------------------- */
	function fetchList(entityName, opts, cb, errCb) {
		try {
			var entity = new MobileCRM.FetchXml.Entity(entityName);
			var cols = (opts.columns || []).slice();
			if (opts.idField && cols.indexOf(opts.idField) < 0) {
				cols.push(opts.idField);
			}
			var i;
			for (i = 0; i < cols.length; i++) {
				entity.addAttribute(cols[i]);
			}

			var outer = new MobileCRM.FetchXml.Filter();
			outer.type = "and";
			var hasFilter = false;

			if (opts.conditions && opts.conditions.length) {
				for (i = 0; i < opts.conditions.length; i++) {
					var c = opts.conditions[i];
					outer.where(c.field, c.op, c.value);
				}
				hasFilter = true;
			}

			if (opts.search && opts.searchFields && opts.searchFields.length) {
				var inner = new MobileCRM.FetchXml.Filter();
				inner.type = "or";
				for (i = 0; i < opts.searchFields.length; i++) {
					inner.where(opts.searchFields[i], "like", "%" + opts.search + "%");
				}
				outer.filters = (outer.filters || []).concat([inner]);
				hasFilter = true;
			}

			if (hasFilter) { entity.filter = outer; }
			if (opts.orderBy) { entity.orderBy(opts.orderBy, !!opts.desc); }

			var fetch = new MobileCRM.FetchXml.Fetch(entity);
			if (opts.pageSize) {
				fetch.count = opts.pageSize;
				fetch.page = opts.page || 1;
			}
			fetch.execute("DynamicEntities", function (result) {
				result = result || [];
				// ensure every row exposes a usable id
				if (opts.idField) {
					for (var j = 0; j < result.length; j++) {
						if (!result[j].id && result[j].properties && result[j].properties[opts.idField]) {
							result[j].id = result[j].properties[opts.idField];
						}
					}
				}
				cb(result);
			}, errCb || reportError, null);
		} catch (ex) {
			(errCb || reportError)(ex.message || String(ex));
		}
	}

	/* ---------------------------------------------------------------
	 * loadRecord — full record by id.
	 * Primary path: MobileCRM.DynamicEntity.loadById (verified against
	 * JSBridge docs: loadById(entityName, id, success, failed, scope)).
	 * Fallback: FetchXml query on the primary key with the fields the
	 * form needs (covers ids that loadById rejects).
	 * fields: array of attribute logical names required by the form.
	 * --------------------------------------------------------------- */
	function loadRecord(entityName, id, fields, cb, errCb) {
		var cleanId = normalizeId(id);

		function fetchFallback(origErr) {
			var ecfg = AppConfig.entities[entityName];
			var idField = ecfg ? ecfg.idField : (entityName + "id");
			fetchList(entityName, {
				columns: fields || [],
				idField: idField,
				conditions: [{ field: idField, op: "eq", value: cleanId }],
				pageSize: 1, page: 1
			}, function (rows) {
				if (rows.length) { cb(rows[0]); }
				else { (errCb || reportError)(origErr || "Record not found: " + cleanId); }
			}, function (err2) {
				(errCb || reportError)(origErr || err2);
			});
		}

		try {
			MobileCRM.DynamicEntity.loadById(entityName, cleanId, function (entity) {
				if (entity && entity.properties) { cb(entity); }
				else { fetchFallback(null); }
			}, function (err) {
				fetchFallback(err);
			}, null);
		} catch (ex) {
			fetchFallback(ex.message || String(ex));
		}
	}

	/* ---------------------------------------------------------------
	 * saveRecord — create (id == null) or update.
	 * --------------------------------------------------------------- */
	function saveRecord(entityName, id, props, cb, errCb) {
		try {
			var entity = id
				? new MobileCRM.DynamicEntity(entityName, normalizeId(id))
				: MobileCRM.DynamicEntity.createNew(entityName);
			for (var key in props) {
				if (props.hasOwnProperty(key)) {
					entity.properties[key] = props[key];
				}
			}
			entity.save(function (err) {
				if (err) { (errCb || reportError)(err); }
				else { cb(this); }
			});
		} catch (ex) {
			(errCb || reportError)(ex.message || String(ex));
		}
	}

	/* ---------------------------------------------------------------
	 * deleteRecord — verified: DynamicEntity.deleteById(entityName,
	 * id, success, failed, scope).
	 * --------------------------------------------------------------- */
	function deleteRecord(entityName, id, cb, errCb) {
		try {
			MobileCRM.DynamicEntity.deleteById(entityName, normalizeId(id), function () { cb(); },
				errCb || reportError, null);
		} catch (ex) {
			(errCb || reportError)(ex.message || String(ex));
		}
	}

	/* deleteRecords — sequential bulk delete; cb(okCount, errors[]) */
	function deleteRecords(entityName, ids, cb) {
		var ok = 0, errors = [], i = 0;
		function next() {
			if (i >= ids.length) { cb(ok, errors); return; }
			var id = ids[i++];
			deleteRecord(entityName, id, function () { ok++; next(); },
				function (err) { errors.push(err); next(); });
		}
		next();
	}

	/* ---------------------------------------------------------------
	 * fetchTimeline — union of activity types regarding a record.
	 * --------------------------------------------------------------- */
	function fetchTimeline(recordId, cb) {
		var defs = AppConfig.timelineActivities;
		var pending = defs.length;
		var items = [];

		function done() {
			items.sort(function (a, b) {
				var da = a.date ? new Date(a.date).getTime() : 0;
				var db = b.date ? new Date(b.date).getTime() : 0;
				return db - da;
			});
			cb(items);
		}

		defs.forEach(function (def) {
			var ecfg = AppConfig.entities[def.entity];
			fetchList(def.entity, {
				columns: ["subject", def.dateField, "statecode"],
				idField: ecfg.idField,
				conditions: [{ field: "regardingobjectid", op: "eq", value: normalizeId(recordId) }],
				orderBy: def.dateField, desc: true, pageSize: 25, page: 1
			}, function (rows) {
				rows.forEach(function (r) {
					items.push({
						entity: def.entity,
						icon: ecfg.icon,
						color: ecfg.color,
						tint: ecfg.tint,
						id: r.id,
						title: r.properties.subject || "(no subject)",
						subtitle: ecfg.singular,
						date: r.properties[def.dateField]
					});
				});
				if (--pending === 0) { done(); }
			}, function () {
				if (--pending === 0) { done(); }
			});
		});
	}

	/* ---------------------------------------------------------------
	 * fetchRelatedContacts — contacts of an account.
	 * --------------------------------------------------------------- */
	function fetchRelatedContacts(accountId, cb) {
		fetchList("contact", {
			columns: ["fullname", "jobtitle", "mobilephone", "emailaddress1"],
			idField: "contactid",
			conditions: [{ field: "parentcustomerid", op: "eq", value: normalizeId(accountId) }],
			orderBy: "fullname", desc: false, pageSize: 50, page: 1
		}, cb, function () { cb([]); });
	}

	/* ---------------------------------------------------------------
	 * fetchAppointmentsRange — appointments starting in [from, to).
	 * --------------------------------------------------------------- */
	function fetchAppointmentsRange(from, to, cb, errCb) {
		fetchList("appointment", {
			columns: ["subject", "scheduledstart", "scheduledend", "location", "regardingobjectid", "statecode"],
			idField: "activityid",
			conditions: [
				{ field: "scheduledstart", op: "ge", value: from },
				{ field: "scheduledstart", op: "lt", value: to }
			],
			orderBy: "scheduledstart", desc: false, pageSize: 500, page: 1
		}, cb, errCb);
	}

	/* ---------------------------------------------------------------
	 * fetchPipelineSummary — counts + total value grouped by stage.
	 * Client-side aggregation to remain offline-safe.
	 * --------------------------------------------------------------- */
	function fetchPipelineSummary(cb) {
		var stageField = AppConfig.pipelineField("stage");
		var valueField = AppConfig.pipelineField("value");
		var cols = ["name"];
		if (stageField) { cols.push(stageField); }
		if (valueField) { cols.push(valueField); }
		fetchList("account", {
			columns: cols, idField: "accountid",
			orderBy: "name", desc: false, pageSize: 500, page: 1
		}, function (rows) {
			var byStage = {};
			var total = 0;
			rows.forEach(function (r) {
				var stage = stageField ? r.properties[stageField] : null;
				var key = (stage === null || stage === undefined) ? "none" : String(stage);
				if (!byStage[key]) { byStage[key] = { count: 0, value: 0 }; }
				byStage[key].count++;
				var v = valueField ? r.properties[valueField] : 0;
				if (typeof v === "object" && v && v.value !== undefined) { v = v.value; }
				v = Number(v) || 0;
				byStage[key].value += v;
				total += v;
			});
			cb({ totalAccounts: rows.length, totalValue: total, byStage: byStage });
		}, function () { cb(null); });
	}

	/* ---------------------------------------------------------------
	 * fetchDashboard — accounts + pipeline + appointment KPIs.
	 * cb({ totalAccounts, totalValue, byStage,
	 *      upcomingAppointments, todayAppointments: [rows] })
	 * --------------------------------------------------------------- */
	function fetchDashboard(cb) {
		fetchPipelineSummary(function (pipe) {
			var now = new Date();
			var dayStart = new Date(now.getFullYear(), now.getMonth(), now.getDate());
			var dayEnd = new Date(now.getFullYear(), now.getMonth(), now.getDate() + 1);
			var weekEnd = new Date(now.getFullYear(), now.getMonth(), now.getDate() + 8);
			// upcoming appointments in the next 7 days (bounded window, not "ever")
			fetchList("appointment", {
				columns: ["subject", "scheduledstart"],
				idField: "activityid",
				conditions: [
					{ field: "scheduledstart", op: "ge", value: now },
					{ field: "scheduledstart", op: "lt", value: weekEnd }
				],
				orderBy: "scheduledstart", desc: false, pageSize: 500, page: 1
			}, function (upcoming) {
				fetchList("appointment", {
					columns: ["subject", "scheduledstart", "scheduledend", "location", "regardingobjectid"],
					idField: "activityid",
					conditions: [
						{ field: "scheduledstart", op: "ge", value: dayStart },
						{ field: "scheduledstart", op: "lt", value: dayEnd }
					],
					orderBy: "scheduledstart", desc: false, pageSize: 50, page: 1
				}, function (today) {
					cb({
						totalAccounts: pipe ? pipe.totalAccounts : 0,
						totalValue: pipe ? pipe.totalValue : 0,
						byStage: pipe ? pipe.byStage : {},
						upcomingAppointments: upcoming.length,
						todayAppointments: today
					});
				}, function () { cb(null); });
			}, function () { cb(null); });
		});
	}

	return {
		inBridge: inBridge,
		normalizeId: normalizeId,
		fetchList: fetchList,
		loadRecord: loadRecord,
		saveRecord: saveRecord,
		deleteRecord: deleteRecord,
		deleteRecords: deleteRecords,
		fetchDashboard: fetchDashboard,
		fetchTimeline: fetchTimeline,
		fetchRelatedContacts: fetchRelatedContacts,
		fetchAppointmentsRange: fetchAppointmentsRange,
		fetchPipelineSummary: fetchPipelineSummary,
		reportError: reportError
	};
})();
