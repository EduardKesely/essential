import { createContext, createElement, useContext, useMemo, type ReactNode } from 'react'
import { useSettings, type Language } from './settings'

const messages = {
  nav_home: { en: 'Home', de: 'Start', es: 'Inicio', ja: 'ホーム' },
  nav_calendar: { en: 'Calendar', de: 'Kalender', es: 'Calendario', ja: 'カレンダー' },
  nav_accounts: { en: 'Accounts', de: 'Firmen', es: 'Cuentas', ja: '取引先' },
  nav_contacts: { en: 'Contacts', de: 'Kontakte', es: 'Contactos', ja: '連絡先' },
  nav_dashboard: { en: 'Dashboard', de: 'Dashboard', es: 'Panel', ja: 'ダッシュボード' },
  home_title: { en: 'Sales CRM', de: 'Sales CRM', es: 'CRM Ventas', ja: 'Sales CRM' },
  home_workspace: { en: 'Workspace', de: 'Arbeitsbereich', es: 'Área de trabajo', ja: 'ワークスペース' },
  greeting: { en: 'Good afternoon', de: 'Guten Tag', es: 'Buenas tardes', ja: 'こんにちは' },
  greeting_morning: { en: 'Good morning', de: 'Guten Morgen', es: 'Buenos días', ja: 'おはようございます' },
  greeting_evening: { en: 'Good evening', de: 'Guten Abend', es: 'Buenas noches', ja: 'こんばんは' },
  today_visits: { en: 'Today’s visits', de: 'Heutige Besuche', es: 'Visitas de hoy', ja: '本日の訪問' },
  open_day: { en: 'Open day', de: 'Tag öffnen', es: 'Abrir día', ja: '日を開く' },
  pipeline_value: { en: 'Pipeline value', de: 'Pipeline-Wert', es: 'Valor de pipeline', ja: 'パイプライン価値' },
  active_accounts: { en: 'Active accounts', de: 'Aktive Firmen', es: 'Cuentas activas', ja: 'アクティブな取引先' },
  visits_week: { en: 'Visits · 7 days', de: 'Besuche · 7 Tage', es: 'Visitas · 7 días', ja: '訪問 · 7日間' },
  new_record: { en: 'New', de: 'Neu', es: 'Nuevo', ja: '新規' },
  save: { en: 'Save', de: 'Speichern', es: 'Guardar', ja: '保存' },
  delete: { en: 'Delete', de: 'Löschen', es: 'Eliminar', ja: '削除' },
  select: { en: 'Select', de: 'Wählen', es: 'Seleccionar', ja: '選択' },
  cancel: { en: 'Cancel', de: 'Abbrechen', es: 'Cancelar', ja: 'キャンセル' },
  load_more: { en: 'Load more', de: 'Mehr laden', es: 'Cargar más', ja: 'さらに読む' },
  agenda: { en: 'Agenda', de: 'Agenda', es: 'Agenda', ja: 'アジェンダ' },
  day: { en: 'Day', de: 'Tag', es: 'Día', ja: '日' },
  week: { en: 'Week', de: 'Woche', es: 'Semana', ja: '週' },
  month: { en: 'Month', de: 'Monat', es: 'Mes', ja: '月' },
  today: { en: 'Today', de: 'Heute', es: 'Hoy', ja: '今日' },
  ai_previsit: { en: 'Pre-visit brief', de: 'Besuchsvorbereitung', es: 'Resumen previo a la visita', ja: '訪問前ブリーフィング' },
  ai_executive: { en: 'Executive summary', de: 'Zusammenfassung', es: 'Resumen ejecutivo', ja: 'エグゼクティブ要約' },
  settings_saved: { en: 'Settings saved', de: 'Einstellungen gespeichert', es: 'Configuración guardada', ja: '設定を保存しました' },
  settings: { en: 'Settings', de: 'Einstellungen', es: 'Configuración', ja: '設定' },
  theme: { en: 'Theme', de: 'Design', es: 'Tema', ja: 'テーマ' },
  language: { en: 'Language', de: 'Sprache', es: 'Idioma', ja: '言語' },
  api_key: { en: 'AI API Key', de: 'AI API-Schlüssel', es: 'Clave API de IA', ja: 'AI APIキー' },
  loading: { en: 'Loading…', de: 'Lädt…', es: 'Cargando…', ja: '読み込み中…' },
  empty: { en: 'No records found.', de: 'Keine Einträge gefunden.', es: 'Sin registros.', ja: 'レコードが見つかりません。' },
  placeholder: { en: 'Migration route ready', de: 'Migrationsroute bereit', es: 'Ruta de migración lista', ja: '移行ルートの準備完了' },
  btn_open_day: { en: 'Open day', de: 'Tag öffnen', es: 'Abrir día', ja: '日を開く' },
  btn_schedule: { en: '+ Schedule a visit', de: '+ Besuch planen', es: '+ Programar visita', ja: '+ 訪問を予定' },
  home_visits_kicker: { en: 'Today’s visits', de: 'Heutige Besuche', es: 'Visitas de hoy', ja: '本日の訪問' },
  home_next: { en: 'next ', de: 'nächste ', es: 'próxima ', ja: '次 ' },
  home_all_done: { en: 'all done \u2713', de: 'alles erledigt \u2713', es: 'todo hecho \u2713', ja: '完了 \u2713' },
  home_next_tag: { en: 'Next', de: 'Nächste', es: 'Próxima', ja: '次' },
  home_kpi_pipeline: { en: 'Pipeline Value', de: 'Pipeline-Wert', es: 'Valor de pipeline', ja: 'パイプライン価値' },
  home_kpi_accounts: { en: 'Active Accounts', de: 'Aktive Firmen', es: 'Cuentas activas', ja: 'アクティブな取引先' },
  home_kpi_upcoming: { en: 'Visits (7 days)', de: 'Besuche (7 Tage)', es: 'Visitas (7 días)', ja: '訪問（7日間）' },
  metrics_daily: { en: 'Daily', de: 'Täglich', es: 'Diario', ja: '日次' },
  metrics_weekly: { en: 'Weekly', de: 'Wöchentlich', es: 'Semanal', ja: '週次' },
  metrics_monthly: { en: 'Monthly', de: 'Monatlich', es: 'Mensual', ja: '月次' },
  metrics_completed: { en: 'Completed visits', de: 'Abgeschlossene Besuche', es: 'Visitas completadas', ja: '完了した訪問' },
  metrics_open: { en: 'Open', de: 'Offen', es: 'Abiertas', ja: '未完了' },
  metrics_canceled: { en: 'Canceled', de: 'Abgesagt', es: 'Canceladas', ja: 'キャンセル' },
  metrics_vs_previous: { en: 'vs previous period', de: 'zum vorherigen Zeitraum', es: 'vs. período anterior', ja: '前期間比' },
  metrics_new_period: { en: 'New in this period', de: 'Neu in diesem Zeitraum', es: 'Nuevo en este período', ja: '今期の新規' },
  metrics_no_change: { en: 'No change from previous period', de: 'Keine Änderung zum vorherigen Zeitraum', es: 'Sin cambios respecto al período anterior', ja: '前期間から変化なし' },
  metrics_trend: { en: 'Completed visits trend', de: 'Trend abgeschlossener Besuche', es: 'Tendencia de visitas completadas', ja: '完了訪問の推移' },
  metrics_tip_completed: { en: 'Completed', de: 'Abgeschlossen', es: 'Completadas', ja: '完了' },
  promo_title: { en: 'Inspections, audits & smart forms', de: 'Inspektionen, Audits & Formulare', es: 'Inspecciones, auditorías y formularios', ja: '点検・監査・スマートフォーム' },
  promo_text: { en: 'All-in-one on the Resco platform you already use.', de: 'Alles auf der Resco-Plattform, die Sie bereits nutzen.', es: 'Todo en la plataforma Resco que ya usa.', ja: 'すでに使用しているRescoプラットフォームで。' },
  promo_cta: { en: 'Explore', de: 'Entdecken', es: 'Explorar', ja: '詳細' },
  form_appt_bad_dates: { en: 'End time must be after the start time.', de: 'Die Endzeit muss nach der Startzeit liegen.', es: 'La hora de finalización debe ser posterior a la hora de inicio.', ja: '終了時刻は開始時刻より後にしてください。' },
} as const

export type MessageKey = keyof typeof messages
type I18nValue = { language: Language; t: (key: MessageKey) => string }
const I18nContext = createContext<I18nValue | null>(null)

export function I18nProvider({ children }: { children: ReactNode }) {
  const { settings } = useSettings()
  const value = useMemo<I18nValue>(() => ({
    language: settings.lang,
    t: (key) => messages[key][settings.lang] ?? messages[key].en,
  }), [settings.lang])
  return createElement(I18nContext.Provider, { value }, children)
}

export function useI18n() {
  const context = useContext(I18nContext)
  if (!context) throw new Error('useI18n must be used within I18nProvider')
  return context
}
