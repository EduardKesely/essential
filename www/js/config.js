/* =========================================================================
 * Sales CRM UI Replacement — Entity registry & app configuration
 * Project: ESSENTIAL (Resco Mobile CRM offline HTML)
 * Standard Dataverse tables only: account, contact, systemuser,
 * task, email, phonecall, appointment.
 * Branding: resco.net — deep navy + signal coral/orange.
 * ========================================================================= */
var AppConfig = (function () {
	"use strict";

	/* ---------------------------------------------------------------
	 * Flat 2D SVG icon set (stroke-based, inherits currentColor).
	 * --------------------------------------------------------------- */
	var SVG = function (inner) {
		return '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">' + inner + "</svg>";
	};
	/* Lucide icon path data (ISC license) — consistent 24px grid, 2px stroke */
	var icons = {
		building: SVG('<path d="M6 22V4a2 2 0 0 1 2-2h8a2 2 0 0 1 2 2v18Z"/><path d="M6 12H4a2 2 0 0 0-2 2v6a2 2 0 0 0 2 2h2"/><path d="M18 9h2a2 2 0 0 1 2 2v9a2 2 0 0 1-2 2h-2"/><path d="M10 6h4"/><path d="M10 10h4"/><path d="M10 14h4"/><path d="M10 18h4"/>'),
		person: SVG('<path d="M19 21v-2a4 4 0 0 0-4-4H9a4 4 0 0 0-4 4v2"/><circle cx="12" cy="7" r="4"/>'),
		people: SVG('<path d="M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2"/><circle cx="9" cy="7" r="4"/><path d="M22 21v-2a4 4 0 0 0-3-3.87"/><path d="M16 3.13a4 4 0 0 1 0 7.75"/>'),
		calendar: SVG('<path d="M8 2v4"/><path d="M16 2v4"/><rect width="18" height="18" x="3" y="4" rx="2"/><path d="M3 10h18"/>'),
		calendarDot: SVG('<path d="M8 2v4"/><path d="M16 2v4"/><rect width="18" height="18" x="3" y="4" rx="2"/><path d="M3 10h18"/><path d="m9 16 2 2 4-4"/>'),
		check: SVG('<path d="m9 11 3 3L22 4"/><path d="M21 12v7a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h11"/>'),
		phone: SVG('<path d="M22 16.92v3a2 2 0 0 1-2.18 2 19.79 19.79 0 0 1-8.63-3.07 19.5 19.5 0 0 1-6-6 19.79 19.79 0 0 1-3.07-8.67A2 2 0 0 1 4.11 2h3a2 2 0 0 1 2 1.72 12.84 12.84 0 0 0 .7 2.81 2 2 0 0 1-.45 2.11L8.09 9.91a16 16 0 0 0 6 6l1.27-1.27a2 2 0 0 1 2.11-.45 12.84 12.84 0 0 0 2.81.7A2 2 0 0 1 22 16.92z"/>'),
		mail: SVG('<rect width="20" height="16" x="2" y="4" rx="2"/><path d="m22 7-8.97 5.7a1.94 1.94 0 0 1-2.06 0L2 7"/>'),
		chart: SVG('<path d="M3 3v18h18"/><path d="M18 17V9"/><path d="M13 17V5"/><path d="M8 17v-3"/>'),
		home: SVG('<path d="m3 9 9-7 9 7v11a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2z"/><polyline points="9 22 9 12 15 12 15 22"/>'),
		clipboard: SVG('<rect width="8" height="4" x="8" y="2" rx="1" ry="1"/><path d="M16 4h2a2 2 0 0 1 2 2v14a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2V6a2 2 0 0 1 2-2h2"/><path d="m9 14 2 2 4-4"/>'),
		spark: SVG('<path d="M9.937 15.5A2 2 0 0 0 8.5 14.063l-6.135-1.582a.5.5 0 0 1 0-.962L8.5 9.936A2 2 0 0 0 9.937 8.5l1.582-6.135a.5.5 0 0 1 .963 0L14.063 8.5A2 2 0 0 0 15.5 9.937l6.135 1.581a.5.5 0 0 1 0 .964L15.5 14.063a2 2 0 0 0-1.437 1.437l-1.582 6.135a.5.5 0 0 1-.963 0z"/>'),
		sync: SVG('<path d="M21 12a9 9 0 0 0-9-9 9.75 9.75 0 0 0-6.74 2.74L3 8"/><path d="M3 3v5h5"/><path d="M3 12a9 9 0 0 0 9 9 9.75 9.75 0 0 0 6.74-2.74L21 16"/><path d="M16 16h5v5"/>'),
		gear: SVG('<path d="M12.22 2h-.44a2 2 0 0 0-2 2v.18a2 2 0 0 1-1 1.73l-.43.25a2 2 0 0 1-2 0l-.15-.08a2 2 0 0 0-2.73.73l-.22.38a2 2 0 0 0 .73 2.73l.15.1a2 2 0 0 1 1 1.72v.51a2 2 0 0 1-1 1.74l-.15.09a2 2 0 0 0-.73 2.73l.22.38a2 2 0 0 0 2.73.73l.15-.08a2 2 0 0 1 2 0l.43.25a2 2 0 0 1 1 1.73V20a2 2 0 0 0 2 2h.44a2 2 0 0 0 2-2v-.18a2 2 0 0 1 1-1.73l.43-.25a2 2 0 0 1 2 0l.15.08a2 2 0 0 0 2.73-.73l.22-.39a2 2 0 0 0-.73-2.73l-.15-.08a2 2 0 0 1-1-1.74v-.5a2 2 0 0 1 1-1.74l.15-.09a2 2 0 0 0 .73-2.73l-.22-.38a2 2 0 0 0-2.73-.73l-.15.08a2 2 0 0 1-2 0l-.43-.25a2 2 0 0 1-1-1.73V4a2 2 0 0 0-2-2z"/><circle cx="12" cy="12" r="3"/>')
	};

	/* ---------------------------------------------------------------
	 * Pipeline tracking on Account — standard Dataverse fields only,
	 * no custom columns required.
	 * --------------------------------------------------------------- */
	var pipeline = {
		fields: {
			stage: "accountcategorycode",   // Choice: repurposed as stage bucket
			value: "creditlimit",           // Money: repurposed as estimated value
			closeDate: null,
			probability: null,
			nextStep: null
		},
		stageOptions: {
			1: "Preferred Customer",
			2: "Standard"
		},
		/* chart palette (ordered) */
		stageColors: ["#0066CC", "#8931B1", "#F25481", "#F2A854", "#00A88E", "#94A3B8"]
	};

	function pipelineField(key) {
		return pipeline.fields[key] || null;
	}

	function pipelineStageLabels() {
		return pipeline.stageOptions;
	}

	/* ---------------------------------------------------------------
	 * Shared option set label maps (offline safe).
	 * --------------------------------------------------------------- */
	var optionSets = {
		prioritycode: { 0: "Low", 1: "Normal", 2: "High" },
		accountcategorycode: { 1: "Preferred Customer", 2: "Standard" },
		industrycode: {
			1: "Accounting", 2: "Agriculture and Non-petrol Natural Resource Extraction",
			3: "Broadcasting Printing and Publishing", 4: "Brokers", 5: "Building Supply Retail",
			6: "Business Services", 7: "Consulting", 8: "Consumer Services",
			9: "Design, Direction and Creative Management", 10: "Distributors, Dispatchers and Processors",
			11: "Doctor's Offices and Clinics", 12: "Durable Manufacturing", 13: "Eating and Drinking Places",
			14: "Entertainment Retail", 15: "Equipment Rental and Leasing", 16: "Financial",
			17: "Food and Tobacco Processing", 18: "Inbound Capital Intensive Processing",
			19: "Inbound Repair and Services", 20: "Insurance", 21: "Legal Services",
			22: "Non-Durable Merchandise Retail", 23: "Outbound Consumer Service",
			24: "Petrochemical Extraction and Distribution", 25: "Service Retail",
			26: "SIG Affiliations", 27: "Social Services", 28: "Special Outbound Trade Contractors",
			29: "Specialty Realty", 30: "Transportation", 31: "Utility Creation and Distribution",
			32: "Vehicle Retail", 33: "Wholesale"
		},
		preferredcontactmethodcode: { 1: "Any", 2: "Email", 3: "Phone", 4: "Fax", 5: "Mail" },
		activity_statecode: { 0: "Open", 1: "Completed", 2: "Canceled", 3: "Scheduled" },
		account_statecode: { 0: "Active", 1: "Inactive" }
	};

	/* ---------------------------------------------------------------
	 * List filters. Each filter: { id, label, conditions }.
	 * `conditions` may be an array or a function returning an array
	 * (for date-relative filters evaluated at query time).
	 * --------------------------------------------------------------- */
	function accountFilters() {
		var f = [{ id: "all", label: "All", conditions: [] }];
		var stageField = pipelineField("stage");
		if (stageField) {
			var labels = pipelineStageLabels();
			Object.keys(labels).forEach(function (k) {
				f.push({ id: "stage" + k, label: labels[k], conditions: [{ field: stageField, op: "eq", value: parseInt(k, 10) }] });
			});
			f.push({ id: "nostage", label: "No stage", conditions: [{ field: stageField, op: "null" }] });
		}
		return f;
	}

	var activityStatusFilters = [
		{ id: "all", label: "All", conditions: [] },
		{ id: "open", label: "Open", conditions: [{ field: "statecode", op: "eq", value: 0 }] },
		{ id: "done", label: "Completed", conditions: [{ field: "statecode", op: "eq", value: 1 }] }
	];

	function startOfToday() {
		var d = new Date();
		return new Date(d.getFullYear(), d.getMonth(), d.getDate());
	}

	var appointmentFilters = [
		{ id: "all", label: "All", conditions: [] },
		{
			id: "today", label: "Today", conditions: function () {
				var from = startOfToday();
				var to = new Date(from.getFullYear(), from.getMonth(), from.getDate() + 1);
				return [{ field: "scheduledstart", op: "ge", value: from }, { field: "scheduledstart", op: "lt", value: to }];
			}
		},
		{
			id: "upcoming", label: "Upcoming", conditions: function () {
				return [{ field: "scheduledstart", op: "ge", value: new Date() }];
			}
		},
		{
			id: "past", label: "Past", conditions: function () {
				return [{ field: "scheduledstart", op: "lt", value: new Date() }];
			}
		}
	];

	var contactFilters = [
		{ id: "all", label: "All", conditions: [] },
		{ id: "email", label: "Has email", conditions: [{ field: "emailaddress1", op: "not-null" }] },
		{ id: "phone", label: "Has phone", conditions: [{ field: "mobilephone", op: "not-null" }] },
		{ id: "company", label: "Has company", conditions: [{ field: "parentcustomerid", op: "not-null" }] }
	];

	/* ---------------------------------------------------------------
	 * Entity registry.
	 * --------------------------------------------------------------- */
	var entities = {

		account: {
			logicalName: "account",
			idField: "accountid",
			displayName: "Accounts",
			singular: "Account",
			icon: icons.building,
			color: "#0066CC",
			tint: "#E5F0FB",
			primaryField: "name",
			list: {
				columns: ["name", "address1_city", "telephone1", "emailaddress1",
					pipelineField("stage"), pipelineField("value")].filter(Boolean),
				title: "name",
				subtitle: function (p) {
					var parts = [];
					if (p.address1_city) parts.push(p.address1_city);
					if (p.telephone1) parts.push(p.telephone1);
					return parts.join(" \u00B7 ");
				},
				meta: function (p) {
					var f = pipelineField("stage");
					if (f && p[f] !== undefined && p[f] !== null) {
						return pipelineStageLabels()[p[f]] || "";
					}
					return "";
				},
				searchFields: ["name", "address1_city", "emailaddress1"],
				filters: accountFilters(),
				orderBy: "name",
				desc: false
			},
			form: {
				sections: [
					{
						label: "General",
						fields: [
							{ name: "name", label: "Account Name", type: "text", required: true },
							{ name: "telephone1", label: "Main Phone", type: "text" },
							{ name: "emailaddress1", label: "Email", type: "text" },
							{ name: "websiteurl", label: "Website", type: "text" },
							{ name: "industrycode", label: "Industry", type: "picklist", options: optionSets.industrycode },
							{ name: "ownerid", label: "Owner", type: "lookup" }
						]
					},
					{
						label: "Sales Pipeline",
						pipeline: true,
						fields: []
					},
					{
						label: "Address",
						fields: [
							{ name: "address1_line1", label: "Street", type: "text" },
							{ name: "address1_city", label: "City", type: "text" },
							{ name: "address1_postalcode", label: "ZIP", type: "text" },
							{ name: "address1_country", label: "Country", type: "text" }
						]
					}
				],
				showTimeline: true
			}
		},

		contact: {
			logicalName: "contact",
			idField: "contactid",
			displayName: "Contacts",
			singular: "Contact",
			icon: icons.people,
			color: "#8931B1",
			tint: "#F3E9F9",
			primaryField: "fullname",
			list: {
				columns: ["fullname", "jobtitle", "parentcustomerid", "mobilephone", "emailaddress1"],
				title: "fullname",
				subtitle: function (p) {
					var parts = [];
					if (p.jobtitle) parts.push(p.jobtitle);
					if (p.parentcustomerid && p.parentcustomerid.primaryName) parts.push(p.parentcustomerid.primaryName);
					return parts.join(" \u00B7 ");
				},
				meta: function (p) { return p.mobilephone || p.emailaddress1 || ""; },
				searchFields: ["fullname", "emailaddress1", "jobtitle"],
				filters: contactFilters,
				orderBy: "fullname",
				desc: false
			},
			form: {
				sections: [
					{
						label: "General",
						fields: [
							{ name: "firstname", label: "First Name", type: "text" },
							{ name: "lastname", label: "Last Name", type: "text", required: true },
							{ name: "jobtitle", label: "Job Title", type: "text" },
							{ name: "parentcustomerid", label: "Company", type: "lookup", targets: ["account"] },
							{ name: "mobilephone", label: "Mobile Phone", type: "text" },
							{ name: "telephone1", label: "Business Phone", type: "text" },
							{ name: "emailaddress1", label: "Email", type: "text" },
							{ name: "preferredcontactmethodcode", label: "Preferred Contact Method", type: "picklist", options: optionSets.preferredcontactmethodcode },
							{ name: "ownerid", label: "Owner", type: "lookup" }
						]
					},
					{
						label: "Address",
						fields: [
							{ name: "address1_line1", label: "Street", type: "text" },
							{ name: "address1_city", label: "City", type: "text" },
							{ name: "address1_postalcode", label: "ZIP", type: "text" },
							{ name: "address1_country", label: "Country", type: "text" }
						]
					}
				]
			}
		},

		task: {
			logicalName: "task",
			idField: "activityid",
			displayName: "Tasks",
			singular: "Task",
			icon: icons.check,
			color: "#00806D",
			tint: "#DDF5F0",
			isActivity: true,
			primaryField: "subject",
			list: {
				columns: ["subject", "scheduledend", "prioritycode", "regardingobjectid", "statecode"],
				title: "subject",
				subtitle: function (p) {
					return (p.regardingobjectid && p.regardingobjectid.primaryName) || "";
				},
				meta: function (p, fmt) { return fmt.date(p.scheduledend); },
				searchFields: ["subject"],
				filters: activityStatusFilters,
				orderBy: "scheduledend",
				desc: true
			},
			form: {
				sections: [
					{
						label: "Task",
						fields: [
							{ name: "subject", label: "Subject", type: "text", required: true },
							{ name: "description", label: "Description", type: "memo" },
							{ name: "scheduledend", label: "Due Date", type: "datetime" },
							{ name: "prioritycode", label: "Priority", type: "picklist", options: optionSets.prioritycode },
							{ name: "regardingobjectid", label: "Regarding", type: "lookup", targets: ["account", "contact"] },
							{ name: "statecode", label: "Status", type: "readonly", options: optionSets.activity_statecode },
							{ name: "ownerid", label: "Owner", type: "lookup" }
						]
					}
				]
			}
		},

		phonecall: {
			logicalName: "phonecall",
			idField: "activityid",
			displayName: "Phone Calls",
			singular: "Phone Call",
			icon: icons.phone,
			color: "#C77414",
			tint: "#FCEEDC",
			isActivity: true,
			primaryField: "subject",
			list: {
				columns: ["subject", "scheduledend", "directioncode", "regardingobjectid", "statecode"],
				title: "subject",
				subtitle: function (p) {
					return (p.regardingobjectid && p.regardingobjectid.primaryName) || "";
				},
				meta: function (p, fmt) { return fmt.date(p.scheduledend); },
				searchFields: ["subject"],
				filters: activityStatusFilters,
				orderBy: "scheduledend",
				desc: true
			},
			form: {
				sections: [
					{
						label: "Phone Call",
						fields: [
							{ name: "subject", label: "Subject", type: "text", required: true },
							{ name: "description", label: "Description", type: "memo" },
							{ name: "scheduledend", label: "Due", type: "datetime" },
							{ name: "directioncode", label: "Outgoing", type: "boolean" },
							{ name: "prioritycode", label: "Priority", type: "picklist", options: optionSets.prioritycode },
							{ name: "regardingobjectid", label: "Regarding", type: "lookup", targets: ["account", "contact"] },
							{ name: "statecode", label: "Status", type: "readonly", options: optionSets.activity_statecode },
							{ name: "ownerid", label: "Owner", type: "lookup" }
						]
					}
				]
			}
		},

		email: {
			logicalName: "email",
			idField: "activityid",
			displayName: "Emails",
			singular: "Email",
			icon: icons.mail,
			color: "#0F6BC4",
			tint: "#E3EFFB",
			isActivity: true,
			primaryField: "subject",
			list: {
				columns: ["subject", "createdon", "directioncode", "regardingobjectid", "statecode"],
				title: "subject",
				subtitle: function (p) {
					return (p.regardingobjectid && p.regardingobjectid.primaryName) || "";
				},
				meta: function (p, fmt) { return fmt.date(p.createdon); },
				searchFields: ["subject"],
				filters: activityStatusFilters,
				orderBy: "createdon",
				desc: true
			},
			form: {
				sections: [
					{
						label: "Email",
						fields: [
							{ name: "subject", label: "Subject", type: "text", required: true },
							{ name: "description", label: "Body", type: "memo" },
							{ name: "directioncode", label: "Outgoing", type: "boolean" },
							{ name: "regardingobjectid", label: "Regarding", type: "lookup", targets: ["account", "contact"] },
							{ name: "statecode", label: "Status", type: "readonly", options: optionSets.activity_statecode },
							{ name: "ownerid", label: "Owner", type: "lookup" }
						]
					}
				]
			}
		},

		appointment: {
			logicalName: "appointment",
			idField: "activityid",
			displayName: "Appointments",
			singular: "Appointment",
			icon: icons.calendarDot,
			color: "#D63A6A",
			tint: "#FDE6EE",
			isActivity: true,
			primaryField: "subject",
			list: {
				columns: ["subject", "scheduledstart", "scheduledend", "location", "regardingobjectid", "statecode"],
				title: "subject",
				subtitle: function (p) {
					var parts = [];
					if (p.location) parts.push(p.location);
					if (p.regardingobjectid && p.regardingobjectid.primaryName) parts.push(p.regardingobjectid.primaryName);
					return parts.join(" \u00B7 ");
				},
				meta: function (p, fmt) { return fmt.dateTime(p.scheduledstart); },
				searchFields: ["subject", "location"],
				filters: appointmentFilters,
				orderBy: "scheduledstart",
				desc: true
			},
			form: {
				sections: [
					{
						label: "Appointment",
						fields: [
							{ name: "subject", label: "Subject", type: "text", required: true },
							{ name: "location", label: "Location", type: "text" },
							{ name: "scheduledstart", label: "Start Time", type: "datetime", required: true },
							{ name: "scheduledend", label: "End Time", type: "datetime", required: true },
							{ name: "description", label: "Description", type: "memo" },
							{ name: "prioritycode", label: "Priority", type: "picklist", options: optionSets.prioritycode },
							{ name: "regardingobjectid", label: "Regarding", type: "lookup", targets: ["account", "contact"] },
							{ name: "statecode", label: "Status", type: "readonly", options: optionSets.activity_statecode },
							{ name: "ownerid", label: "Owner", type: "lookup" }
						]
					}
				],
				// Dataverse rejects appointment create/update when start > end — this bounces
				// back only during sync (long after the user has moved on), so validate up
				// front and block the save instead. Returns an i18n key, or null if valid.
				validate: function (p) {
					if (!p.scheduledstart || !p.scheduledend) { return null; }
					var s = p.scheduledstart instanceof Date ? p.scheduledstart : new Date(p.scheduledstart);
					var e = p.scheduledend instanceof Date ? p.scheduledend : new Date(p.scheduledend);
					if (isNaN(s.getTime()) || isNaN(e.getTime())) { return null; }
					return s.getTime() > e.getTime() ? "form_appt_bad_dates" : null;
				}
			}
		}
	};

	/* Home screen tiles (order matters).
	 * task & email intentionally not shown as tiles — still reachable
	 * from account timelines and deep links. */
	var homeTiles = [
		{ kind: "entity", entity: "account" },
		{ kind: "entity", entity: "contact" },
		{ kind: "calendar", label: "Calendar", icon: icons.calendar, color: "#0E8074", tint: "#E4F3F0" },
		{ kind: "entity", entity: "appointment" }
	];

	/* Upsell / cross-sell content (rendered on #/upsell) */
	var upsell = {
		title: "Do more with Resco",
		heroTitle: "Need inspections & smart forms?",
		heroText: "Your Sales CRM runs on the Resco Mobile Platform. The same platform powers dynamic inspections, audits, questionnaires and field-service apps \u2014 fully offline, no code required.",
		url: "https://www.resco.net/platform-overview/",
		points: [
			{ icon: icons.clipboard, title: "Inspections & Audits", text: "Drag-and-drop smart forms with photos, signatures, barcodes and scoring \u2014 offline-first." },
			{ icon: icons.check, title: "Rules Engine", text: "Advanced business logic and validations without writing code." },
			{ icon: icons.chart, title: "Reports & Dashboards", text: "Turn collected field data into branded PDF reports instantly." },
			{ icon: icons.spark, title: "AI-powered workflows", text: "AI features that speed up day-to-day work for field teams." }
		]
	};

	/* Activity types rolled up into the Account timeline */
	var timelineActivities = [
		{ entity: "task", dateField: "scheduledend" },
		{ entity: "phonecall", dateField: "scheduledend" },
		{ entity: "email", dateField: "createdon" },
		{ entity: "appointment", dateField: "scheduledstart" }
	];

	/* Currency symbol used for pipeline/money display (Dataverse currency is
	 * org-wide; adjust here if your org uses a different one). */
	var currencySymbol = "\u20AC";

	return {
		icons: icons,
		entities: entities,
		homeTiles: homeTiles,
		upsell: upsell,
		timelineActivities: timelineActivities,
		optionSets: optionSets,
		pipeline: pipeline,
		pipelineField: pipelineField,
		pipelineStageLabels: pipelineStageLabels,
		currencySymbol: currencySymbol,
		listPageSize: 50
	};
})();
