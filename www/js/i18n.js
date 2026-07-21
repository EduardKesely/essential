/* =========================================================================
 * Sales CRM — Internationalisation module
 * Supported locales: en (English), de (German), es (Spanish), ja (Japanese)
 * Usage:  I18N.t("key")          — translate a key in the current locale
 *         I18N.locale()          — returns the BCP-47 locale string
 *         I18N.setLocale("de")   — change locale (called by AppSettings.set)
 * ========================================================================= */
var I18N = (function () {
	"use strict";

	var current = "en";

	var dict = {
		/* ── Navigation ──────────────────────────────────────────────── */
		nav_home:        { en: "Home",      de: "Start",    es: "Inicio",    ja: "ホーム" },
		nav_calendar:    { en: "Calendar",  de: "Kalender", es: "Calendario",ja: "カレンダー" },
		nav_accounts:    { en: "Accounts",  de: "Firmen",   es: "Cuentas",   ja: "取引先" },
		nav_contacts:    { en: "Contacts",  de: "Kontakte", es: "Contactos", ja: "連絡先" },

		/* ── Header / common buttons ─────────────────────────────────── */
		btn_back:        { en: "Back",      de: "Zurück",   es: "Volver",    ja: "戻る" },
		btn_new:         { en: "+",         de: "+",        es: "+",         ja: "+" },
		btn_save:        { en: "Save",      de: "Speichern",es: "Guardar",   ja: "保存" },
		btn_saving:      { en: "Saving…",   de: "Speichern…",es: "Guardando…",ja: "保存中…" },
		btn_delete:      { en: "Delete",    de: "Löschen",  es: "Eliminar",  ja: "削除" },
		btn_deleting:    { en: "Deleting…", de: "Löschen…", es: "Eliminando…",ja: "削除中…" },
		btn_cancel:      { en: "Cancel",    de: "Abbrechen",es: "Cancelar",  ja: "キャンセル" },
		btn_select:      { en: "Select",    de: "Wählen",   es: "Seleccionar",ja: "選択" },
		btn_load_more:   { en: "Load more", de: "Mehr laden",es: "Cargar más",ja: "さらに読む" },
		btn_open_day:    { en: "Open day",  de: "Tag öffnen",es: "Abrir día", ja: "日を開く" },
		btn_schedule:    { en: "+ Schedule a visit", de: "+ Besuch planen", es: "+ Programar visita", ja: "+ 訪問を予定" },

		/* ── Home screen ─────────────────────────────────────────────── */
		home_title:      { en: "Sales CRM", de: "Sales CRM", es: "CRM Ventas", ja: "Sales CRM" },
		greeting_morning:{ en: "Good morning",   de: "Guten Morgen",  es: "Buenos días",     ja: "おはようございます" },
		greeting_afternoon:{ en: "Good afternoon",de: "Guten Tag",     es: "Buenas tardes",   ja: "こんにちは" },
		greeting_evening:{ en: "Good evening",   de: "Guten Abend",   es: "Buenas noches",   ja: "こんばんは" },
		home_visits_kicker: { en: "Today\u2019s visits", de: "Heutige Besuche", es: "Visitas de hoy", ja: "本日の訪問" },
		home_next:       { en: "next ", de: "nächste ", es: "próxima ", ja: "次 " },
		home_all_done:   { en: "all done \u2713", de: "alles erledigt \u2713", es: "todo hecho \u2713", ja: "完了 \u2713" },
		home_loading:    { en: "Loading today\u2019s plan\u2026", de: "Plan wird geladen\u2026", es: "Cargando plan\u2026", ja: "読み込み中\u2026" },
		home_no_visits:  { en: "No visits scheduled today.", de: "Heute keine Besuche geplant.", es: "Sin visitas hoy.", ja: "本日の訪問なし。" },
		home_workspace:  { en: "Workspace", de: "Arbeitsbereich", es: "Área de trabajo", ja: "ワークスペース" },
		home_dashboard_loading: { en: "Loading dashboard\u2026", de: "Dashboard lädt\u2026", es: "Cargando panel\u2026", ja: "読み込み中\u2026" },
		home_dashboard_unavailable: { en: "Dashboard data unavailable.", de: "Dashboard-Daten nicht verfügbar.", es: "Datos del panel no disponibles.", ja: "データ利用不可。" },
		home_kpi_pipeline: { en: "Pipeline Value",  de: "Pipeline-Wert",  es: "Valor de pipeline",  ja: "パイプライン価値" },
		home_kpi_accounts: { en: "Active Accounts", de: "Aktive Firmen",  es: "Cuentas activas",    ja: "アクティブな取引先" },
		home_kpi_upcoming: { en: "Visits (7 days)",  de: "Besuche (7 Tage)", es: "Visitas (7 días)", ja: "訪問（7日間）" },
		home_next_tag:     { en: "Next",  de: "Nächste", es: "Próxima", ja: "次" },
		promo_title:     { en: "Inspections, audits & smart forms", de: "Inspektionen, Audits & Formulare", es: "Inspecciones, auditorías y formularios", ja: "点検・監査・スマートフォーム" },
		promo_text:      { en: "All-in-one on the Resco platform you already use.", de: "Alles auf der Resco-Plattform, die Sie bereits nutzen.", es: "Todo en la plataforma Resco que ya usa.", ja: "すでに使用しているRescoプラットフォームで。" },
		promo_cta:       { en: "Explore", de: "Entdecken", es: "Explorar", ja: "詳細" },

		/* ── Entity names ─────────────────────────────────────────────── */
		entity_account:  { en: "Account",     de: "Firma",        es: "Cuenta",       ja: "取引先" },
		entity_accounts: { en: "Accounts",    de: "Firmen",       es: "Cuentas",      ja: "取引先一覧" },
		entity_contact:  { en: "Contact",     de: "Kontakt",      es: "Contacto",     ja: "連絡先" },
		entity_contacts: { en: "Contacts",    de: "Kontakte",     es: "Contactos",    ja: "連絡先一覧" },
		entity_task:     { en: "Task",        de: "Aufgabe",      es: "Tarea",        ja: "タスク" },
		entity_tasks:    { en: "Tasks",       de: "Aufgaben",     es: "Tareas",       ja: "タスク一覧" },
		entity_phonecall:{ en: "Phone Call",  de: "Anruf",        es: "Llamada",      ja: "電話" },
		entity_phonecalls:{ en:"Phone Calls", de: "Anrufe",       es: "Llamadas",     ja: "電話一覧" },
		entity_email:    { en: "Email",       de: "E-Mail",       es: "Correo",       ja: "メール" },
		entity_emails:   { en: "Emails",      de: "E-Mails",      es: "Correos",      ja: "メール一覧" },
		entity_appointment: { en: "Appointment", de: "Termin",    es: "Cita",         ja: "予定" },
		entity_appointments: { en: "Appointments", de: "Termine", es: "Citas",        ja: "予定一覧" },
		entity_calendar: { en: "Calendar",    de: "Kalender",     es: "Calendario",   ja: "カレンダー" },

		/* ── List screen ─────────────────────────────────────────────── */
		list_search_placeholder: { en: "Search {entity}\u2026", de: "{entity} suchen\u2026", es: "Buscar {entity}\u2026", ja: "{entity}を検索\u2026" },
		list_no_records:  { en: "No records found.", de: "Keine Einträge gefunden.", es: "Sin registros.", ja: "レコードが見つかりません。" },
		list_failed:      { en: "Failed to load:", de: "Fehler beim Laden:", es: "Error al cargar:", ja: "読み込み失敗:" },
		list_loading:     { en: "Loading\u2026", de: "Lädt\u2026", es: "Cargando\u2026", ja: "読み込み中\u2026" },
		list_selected:    { en: "{n} selected", de: "{n} ausgewählt", es: "{n} seleccionado(s)", ja: "{n}件選択中" },
		bulk_delete_confirm: { en: "Delete {n} record(s)? This cannot be undone.", de: "{n} Einträge löschen? Dies kann nicht rückgängig gemacht werden.", es: "¿Eliminar {n} registro(s)? No se puede deshacer.", ja: "{n}件のレコードを削除しますか？元に戻せません。" },
		bulk_deleted_errors: { en: "Deleted {ok}. Failed: {err}\n", de: "{ok} gelöscht. Fehlgeschlagen: {err}\n", es: "Eliminados {ok}. Fallidos: {err}\n", ja: "{ok}件削除。失敗: {err}\n" },
		filter_all:       { en: "All",       de: "Alle",     es: "Todos",    ja: "すべて" },
		filter_open:      { en: "Open",      de: "Offen",    es: "Abiertos", ja: "オープン" },
		filter_done:      { en: "Completed", de: "Abgeschl.",es: "Completados",ja: "完了" },
		filter_today:     { en: "Today",     de: "Heute",    es: "Hoy",      ja: "今日" },
		filter_upcoming:  { en: "Upcoming",  de: "Demnächst",es: "Próximas", ja: "予定" },
		filter_past:      { en: "Past",      de: "Vergangen",es: "Pasadas",  ja: "過去" },
		filter_has_email: { en: "Has email", de: "Hat E-Mail",es: "Con correo",ja: "メールあり" },
		filter_has_phone: { en: "Has phone", de: "Hat Telefon",es: "Con teléfono",ja: "電話あり" },
		filter_has_company:{ en: "Has company",de: "Hat Firma",es: "Con empresa",ja: "会社あり" },

		/* ── Form screen ─────────────────────────────────────────────── */
		form_new_prefix: { en: "New ", de: "Neu: ", es: "Nuevo/a ", ja: "新規 " },
		form_save_failed:{ en: "Save failed: ", de: "Speichern fehlgeschlagen: ", es: "Error al guardar: ", ja: "保存エラー: " },
		form_required:   { en: "Please fill in: ", de: "Bitte ausfüllen: ", es: "Por favor complete: ", ja: "必須入力: " },
		form_appt_bad_dates: { en: "End time must be after the start time.", de: "Die Endzeit muss nach der Startzeit liegen.", es: "La hora de finalización debe ser posterior a la hora de inicio.", ja: "終了時刻は開始時刻より後にしてください。" },
		form_cannot_open:{ en: "Cannot open record: missing id.", de: "Datensatz kann nicht geöffnet werden: fehlende ID.", es: "No se puede abrir el registro: sin ID.", ja: "レコードを開けません: IDがありません。" },
		form_load_failed:{ en: "Failed to load record.", de: "Datensatz konnte nicht geladen werden.", es: "Error al cargar el registro.", ja: "レコードの読み込みに失敗しました。" },
		form_section_general: { en: "General", de: "Allgemein", es: "General", ja: "基本情報" },
		form_section_pipeline:{ en: "Sales Pipeline", de: "Sales-Pipeline", es: "Pipeline de ventas", ja: "販売パイプライン" },
		form_section_address: { en: "Address", de: "Adresse", es: "Dirección", ja: "住所" },
		form_section_task:    { en: "Task",    de: "Aufgabe", es: "Tarea",    ja: "タスク" },
		form_section_phonecall:{ en: "Phone Call", de: "Telefonanruf", es: "Llamada", ja: "電話" },
		form_section_email:   { en: "Email",   de: "E-Mail",  es: "Correo",  ja: "メール" },
		form_section_appointment: { en: "Appointment", de: "Termin", es: "Cita", ja: "予定" },
		field_account_name:  { en: "Account Name",  de: "Firmenname",      es: "Nombre de cuenta",  ja: "取引先名" },
		field_telephone:     { en: "Main Phone",    de: "Haupttelefon",    es: "Teléfono principal", ja: "電話番号" },
		field_email:         { en: "Email",         de: "E-Mail",          es: "Correo",             ja: "メール" },
		field_website:       { en: "Website",       de: "Webseite",        es: "Sitio web",          ja: "ウェブサイト" },
		field_industry:      { en: "Industry",      de: "Branche",         es: "Industria",          ja: "業種" },
		field_owner:         { en: "Owner",         de: "Verantwortlich",  es: "Responsable",        ja: "担当者" },
		field_firstname:     { en: "First Name",    de: "Vorname",         es: "Nombre",             ja: "名" },
		field_lastname:      { en: "Last Name",     de: "Nachname",        es: "Apellido",           ja: "姓" },
		field_jobtitle:      { en: "Job Title",     de: "Berufsbezeichnung",es: "Cargo",             ja: "役職" },
		field_company:       { en: "Company",       de: "Firma",           es: "Empresa",            ja: "会社" },
		field_mobile:        { en: "Mobile Phone",  de: "Mobiltelefon",    es: "Móvil",              ja: "携帯" },
		field_bizphone:      { en: "Business Phone",de: "Geschäftstelefon",es: "Tel. empresarial",   ja: "会社電話" },
		field_pref_contact:  { en: "Preferred Contact Method", de: "Bevorzugter Kontaktweg", es: "Método de contacto preferido", ja: "優先連絡方法" },
		field_street:        { en: "Street",        de: "Straße",          es: "Calle",              ja: "番地" },
		field_city:          { en: "City",          de: "Stadt",           es: "Ciudad",             ja: "市区町村" },
		field_zip:           { en: "ZIP",           de: "PLZ",             es: "CP",                 ja: "郵便番号" },
		field_country:       { en: "Country",       de: "Land",            es: "País",               ja: "国" },
		field_subject:       { en: "Subject",       de: "Betreff",         es: "Asunto",             ja: "件名" },
		field_description:   { en: "Description",   de: "Beschreibung",    es: "Descripción",        ja: "説明" },
		field_due:           { en: "Due Date",      de: "Fälligkeitsdatum",es: "Fecha límite",       ja: "期日" },
		field_priority:      { en: "Priority",      de: "Priorität",       es: "Prioridad",          ja: "優先度" },
		field_regarding:     { en: "Regarding",     de: "Betreff",         es: "En relación a",      ja: "関連先" },
		field_status:        { en: "Status",        de: "Status",          es: "Estado",             ja: "ステータス" },
		field_outgoing:      { en: "Outgoing",      de: "Ausgehend",       es: "Saliente",           ja: "発信" },
		field_body:          { en: "Body",          de: "Inhalt",          es: "Cuerpo",             ja: "本文" },
		field_location:      { en: "Location",      de: "Ort",             es: "Ubicación",          ja: "場所" },
		field_start:         { en: "Start Time",    de: "Startzeit",       es: "Hora de inicio",     ja: "開始時刻" },
		field_end:           { en: "End Time",      de: "Endzeit",         es: "Hora de fin",        ja: "終了時刻" },
		field_sales_stage:   { en: "Sales Stage",   de: "Verkaufsphase",   es: "Etapa de ventas",    ja: "商談ステージ" },
		field_est_value:     { en: "Estimated Value",de: "Geschätzter Wert",es: "Valor estimado",    ja: "見積金額" },
		field_close_date:    { en: "Expected Close Date",de: "Erwartetes Abschlussdatum",es: "Fecha cierre esperada",ja: "予想クローズ日" },
		field_probability:   { en: "Probability (%)",de: "Wahrscheinlichkeit (%)",es: "Probabilidad (%)",ja: "確度 (%)" },
		field_next_step:     { en: "Next Step",     de: "Nächster Schritt",es: "Próximo paso",       ja: "次のアクション" },

		/* ── Account form related panels ─────────────────────────────── */
		account_contacts_title: { en: "Contacts", de: "Kontakte", es: "Contactos", ja: "連絡先" },
		account_add_contact:    { en: "+ Add",    de: "+ Hinzufügen", es: "+ Agregar", ja: "+ 追加" },
		account_no_contacts:    { en: "No contacts.", de: "Keine Kontakte.", es: "Sin contactos.", ja: "連絡先なし。" },
		account_timeline_title: { en: "Activity Timeline", de: "Aktivitäten", es: "Cronología", ja: "活動タイムライン" },
		account_add_task:       { en: "+ Task",   de: "+ Aufgabe",    es: "+ Tarea",  ja: "+ タスク" },
		account_add_call:       { en: "+ Call",   de: "+ Anruf",      es: "+ Llamada",ja: "+ 電話" },
		account_add_appt:       { en: "+ Appt",   de: "+ Termin",     es: "+ Cita",   ja: "+ 予定" },
		account_no_activities:  { en: "No activities yet.", de: "Noch keine Aktivitäten.", es: "Sin actividades.", ja: "活動なし。" },

		/* ── Lookup picker ───────────────────────────────────────────── */
		picker_title:    { en: "Select record",  de: "Datensatz wählen", es: "Seleccionar registro", ja: "レコードを選択" },
		picker_search:   { en: "Search\u2026",   de: "Suchen\u2026",     es: "Buscar\u2026",         ja: "検索\u2026" },
		picker_no_records:{ en: "No records found.", de: "Keine Einträge.", es: "Sin registros.", ja: "レコードなし。" },
		picker_failed:   { en: "Failed to load:", de: "Fehler:",          es: "Error:",               ja: "エラー:" },
		lookup_select:   { en: "+ Select",  de: "+ Wählen",  es: "+ Seleccionar", ja: "+ 選択" },
		lookup_change:   { en: "Change",    de: "Ändern",   es: "Cambiar",       ja: "変更" },
		lookup_clear:    { en: "Clear",     de: "Löschen",  es: "Quitar",        ja: "クリア" },

		/* ── Calendar ────────────────────────────────────────────────── */
		cal_agenda:      { en: "Agenda",  de: "Agenda",  es: "Agenda",     ja: "アジェンダ" },
		cal_day:         { en: "Day",     de: "Tag",     es: "Día",        ja: "日" },
		cal_week:        { en: "Week",    de: "Woche",   es: "Semana",     ja: "週" },
		cal_month:       { en: "Month",   de: "Monat",   es: "Mes",        ja: "月" },
		cal_today:       { en: "Today",   de: "Heute",   es: "Hoy",        ja: "今日" },
		cal_next30:      { en: "Next 30 days", de: "Nächste 30 Tage", es: "Próximos 30 días", ja: "今後30日" },
		cal_loading:     { en: "Loading visits\u2026", de: "Lädt Termine\u2026", es: "Cargando visitas\u2026", ja: "読み込み中\u2026" },
		cal_no_agenda:   { en: "No visits in the next 30 days.", de: "Keine Besuche in den nächsten 30 Tagen.", es: "Sin visitas en los próximos 30 días.", ja: "今後30日の訪問なし。" },
		cal_no_agenda_hint: { en: "Tap + to schedule one.", de: "Tippen Sie + um einen Termin zu planen.", es: "Pulse + para programar.", ja: "+ で予定を追加。" },
		cal_no_day:      { en: "Nothing scheduled on this day.", de: "Heute nichts geplant.", es: "Nada programado.", ja: "予定なし。" },
		cal_no_day_hint: { en: "Tap + to add a visit.", de: "Tippen Sie + um einen Besuch hinzuzufügen.", es: "Pulse + para añadir visita.", ja: "+ で訪問を追加。" },
		cal_failed:      { en: "Failed to load visits: ", de: "Fehler beim Laden: ", es: "Error al cargar: ", ja: "読み込み失敗: " },
		cal_no_subject:  { en: "(no subject)", de: "(kein Betreff)", es: "(sin asunto)", ja: "(件名なし)" },
		cal_other_time:  { en: "Other",  de: "Andere",  es: "Otro",  ja: "その他" },

		/* ── Upsell screen ───────────────────────────────────────────── */
		ups_title:       { en: "Do more with Resco", de: "Mehr mit Resco", es: "Haz más con Resco", ja: "Rescoでもっと" },
		ups_hero_title:  { en: "Need inspections & smart forms?", de: "Inspektionen & Smart Forms?", es: "¿Necesita inspecciones?", ja: "点検・スマートフォームが必要ですか？" },
		ups_hero_text:   { en: "Your Sales CRM runs on the Resco Mobile Platform. The same platform powers dynamic inspections, audits, questionnaires and field-service apps \u2014 fully offline, no code required.", de: "Ihr Sales CRM läuft auf der Resco Mobile Platform. Die gleiche Plattform ermöglicht dynamische Inspektionen, Audits und Fragebögen \u2014 vollständig offline, kein Code erforderlich.", es: "Su CRM de ventas funciona en la Resco Mobile Platform. La misma plataforma impulsa inspecciones dinámicas, auditorías y cuestionarios \u2014 totalmente sin conexión.", ja: "このSales CRMはRescoモバイルプラットフォーム上で動作します。同じプラットフォームで動的な点検、監査、アンケートを実現できます。完全オフライン対応。" },
		ups_cta:         { en: "Open resco.net \u2197", de: "resco.net öffnen \u2197", es: "Abrir resco.net \u2197", ja: "resco.netを開く \u2197" },
		ups_platform_hdr:{ en: "Platform overview \u2014 resco.net", de: "Plattformübersicht \u2014 resco.net", es: "Descripción de la plataforma \u2014 resco.net", ja: "プラットフォーム概要 \u2014 resco.net" },
		ups_open_browser:{ en: "Open in browser", de: "Im Browser öffnen", es: "Abrir en navegador", ja: "ブラウザで開く" },
		ups_loading_iframe: { en: "Loading resco.net\u2026", de: "resco.net wird geladen\u2026", es: "Cargando resco.net\u2026", ja: "resco.netを読み込み中\u2026" },
		ups_iframe_fallback: { en: "If the page does not appear, tap <b>Open in browser</b> above.", de: "Wenn die Seite nicht erscheint, tippen Sie oben auf <b>Im Browser öffnen</b>.", es: "Si la página no aparece, pulse <b>Abrir en navegador</b>.", ja: "ページが表示されない場合は上の<b>ブラウザで開く</b>をタップしてください。" },

		/* ── Settings screen ─────────────────────────────────────────── */
		settings_title:  { en: "Settings",  de: "Einstellungen", es: "Configuración", ja: "設定" },
		settings_ai_key_label: { en: "AI API Key", de: "AI API-Schlüssel", es: "Clave API de IA", ja: "AI APIキー" },
		settings_ai_key_hint:  { en: "OpenAI (sk-…) or OpenRouter (sk-or-v1-…) key. Required for AI summaries.", de: "OpenAI- (sk-…) oder OpenRouter-Schlüssel (sk-or-v1-…). Erforderlich für KI-Zusammenfassungen.", es: "Clave de OpenAI (sk-…) u OpenRouter (sk-or-v1-…). Requerida para resúmenes de IA.", ja: "OpenAI (sk-…) または OpenRouter (sk-or-v1-…) キー。AI要約に必要です。" },
		settings_ai_key_placeholder: { en: "sk-… or sk-or-v1-…", de: "sk-… oder sk-or-v1-…", es: "sk-… o sk-or-v1-…", ja: "sk-… または sk-or-v1-…" },
		settings_theme_label: { en: "Theme", de: "Design",  es: "Tema",  ja: "テーマ" },
		settings_theme_light: { en: "Light", de: "Hell",    es: "Claro", ja: "ライト" },
		settings_theme_dark:  { en: "Dark",  de: "Dunkel",  es: "Oscuro",ja: "ダーク" },
		settings_lang_label:  { en: "Language", de: "Sprache",  es: "Idioma",    ja: "言語" },
		settings_saved:       { en: "Settings saved.", de: "Einstellungen gespeichert.", es: "Configuración guardada.", ja: "設定を保存しました。" },
		settings_switch_app_label: { en: "App / Organization", de: "App / Organisation", es: "App / Organización", ja: "アプリ／組織" },
		settings_switch_app_hint:  { en: "If your account has access to multiple Resco apps or projects, open Setup to switch between them.", de: "Wenn Ihr Konto Zugriff auf mehrere Resco-Apps oder -Projekte hat, öffnen Sie Setup, um zu wechseln.", es: "Si su cuenta tiene acceso a varias apps o proyectos de Resco, abra Configuración para cambiar entre ellos.", ja: "アカウントが複数のRescoアプリ／プロジェクトにアクセスできる場合は、セットアップを開いて切り替えてください。" },
		settings_switch_app_btn:   { en: "Open Setup \u2192", de: "Setup öffnen \u2192", es: "Abrir configuración \u2192", ja: "セットアップを開く \u2192" },
		settings_switch_app_unavailable: { en: "Not available in this environment. Open Setup from the app menu on your device.", de: "In dieser Umgebung nicht verfügbar. Öffnen Sie Setup über das App-Menü auf Ihrem Gerät.", es: "No disponible en este entorno. Abra Configuración desde el menú de la app en su dispositivo.", ja: "この環境では利用できません。デバイスのアプリメニューからセットアップを開いてください。" },

		/* ── AI Summary ──────────────────────────────────────────────── */
		ai_badge:        { en: "AI Summary", de: "KI-Zusammenfassung", es: "Resumen IA", ja: "AI要約" },
		ai_generate:     { en: "Generate AI Summary", de: "KI-Zusammenfassung erstellen", es: "Generar resumen IA", ja: "AI要約を生成" },
		ai_regenerate:   { en: "Regenerate Summary", de: "Zusammenfassung neu erstellen", es: "Regenerar resumen", ja: "要約を再生成" },
		ai_copy:         { en: "Copy",   de: "Kopieren", es: "Copiar", ja: "コピー" },
		ai_copied:       { en: "Copied!", de: "Kopiert!", es: "¡Copiado!", ja: "コピー済み！" },
		ai_result_title_previsit:  { en: "Pre-Visit Brief", de: "Besuchsvorbereitung", es: "Resumen previo a la visita", ja: "訪問前ブリーフィング" },
		ai_result_title_executive: { en: "Executive Summary", de: "Zusammenfassung", es: "Resumen ejecutivo", ja: "要約" },
		ai_gathering:    { en: "Gathering CRM data\u2026", de: "CRM-Daten werden gesammelt\u2026", es: "Recopilando datos CRM\u2026", ja: "CRMデータを収集中\u2026" },
		ai_calling:      { en: "Generating with AI\u2026", de: "KI erstellt Zusammenfassung\u2026", es: "Generando con IA\u2026", ja: "AIが生成中\u2026" },
		ai_step_account:       { en: "Account",       de: "Firma",      es: "Cuenta",        ja: "取引先" },
		ai_step_contacts:      { en: "Contacts",      de: "Kontakte",   es: "Contactos",     ja: "連絡先" },
		ai_step_tasks:         { en: "Tasks",         de: "Aufgaben",   es: "Tareas",        ja: "タスク" },
		ai_step_phonecalls:    { en: "Phone calls",   de: "Anrufe",     es: "Llamadas",      ja: "電話" },
		ai_step_emails:        { en: "Emails",        de: "E-Mails",    es: "Correos",       ja: "メール" },
		ai_step_appointments:  { en: "Appointments",  de: "Termine",    es: "Citas",         ja: "予定" },
		ai_step_generating:    { en: "Generating summary\u2026", de: "Zusammenfassung wird erstellt\u2026", es: "Generando resumen\u2026", ja: "要約を生成中\u2026" },
		ai_focus_label:        { en: "Type",          de: "Typ",        es: "Tipo",          ja: "種類" },
		ai_focus_previsit:     { en: "Pre-visit brief",    de: "Besuchsvorbereitung", es: "Resumen previo a la visita", ja: "訪問前ブリーフィング" },
		ai_focus_executive:    { en: "Executive summary",  de: "Zusammenfassung",     es: "Resumen ejecutivo",          ja: "エグゼクティブ要約" },
		ai_not_in_bridge:      { en: "Open this on the device (Resco app) to generate a summary.", de: "Öffnen Sie dies auf dem Gerät (Resco App) um eine Zusammenfassung zu erstellen.", es: "Abra esto en el dispositivo (app Resco) para generar un resumen.", ja: "Rescoアプリ上でこのフォームを開くと要約を生成できます。" },

		/* ── AI language instruction ──────────────────────────────────── */
		ai_lang_instruction: { en: "", de: "Antworte ausschließlich auf Deutsch.", es: "Responde únicamente en español.", ja: "必ず日本語で回答してください。" }
	};

	function t(key, vars) {
		var entry = dict[key];
		if (!entry) { return key; }
		var text = entry[current] || entry["en"] || key;
		if (vars) {
			Object.keys(vars).forEach(function (k) { text = text.replace("{" + k + "}", vars[k]); });
		}
		return text;
	}

	function locale() {
		var map = { en: "en", de: "de", es: "es", ja: "ja" };
		return map[current] || "en";
	}

	function setLocale(lang) {
		if (["en", "de", "es", "ja"].indexOf(lang) >= 0) { current = lang; }
	}

	return { t: t, locale: locale, setLocale: setLocale };
})();
