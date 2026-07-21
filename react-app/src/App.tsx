import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type FormEvent, type ReactNode } from 'react'
import { HashRouter, Link, Navigate, Route, Routes, useLocation, useNavigate, useParams, useSearchParams } from 'react-router-dom'
import { AI_MODES, gatherAccountSnapshot, markdownBlocks, requestSummary, type AiMode } from './ai'
import { addDays, calendarRange, calendarViews, groupAppointments, parseDateKey, shiftCalendar, startOfDay, startOfWeek, toDateKey, type CalendarView } from './calendar'
import { entities, homeTiles, listPageSize, optionSets, pipeline, timelineActivities, type Condition, type EntityName, type FieldConfig } from './config'
import { createDataAdapter, toLookup, type CrmProperties, type CrmRecord, type CrmValue, type DataAdapter, type Lookup } from './data'
import { formatDate } from './format'
import { resolveFilterConditions, validateForm } from './form'
import { I18nProvider, useI18n } from './i18n'
import { buildAppointmentMetrics, metricBucketLabel, shiftPeriod, smoothLinePath, type MetricsPeriod } from './metrics'
import { languages, SettingsProvider, useSettings, type Language } from './settings'
import './App.css'

/* ------------------------------------------------------------------ *
 * Data context / providers
 * ------------------------------------------------------------------ */
const DataContext = createContext<DataAdapter | null>(null)
const useData = () => {
  const adapter = useContext(DataContext)
  if (!adapter) throw new Error('Data adapter is unavailable')
  return adapter
}

type ToastState = { message: string; id: number } | null
const ToastContext = createContext<(message: string) => void>(() => {})
const useToast = () => useContext(ToastContext)
function ToastHost({ toast }: { toast: ToastState }) {
  if (!toast) return null
  return <div className="toast" role="status" aria-live="polite" key={toast.id}>{toast.message}</div>
}
function AppProviders({ children, adapter = createDataAdapter() }: { children: ReactNode; adapter?: DataAdapter }) {
  const [toast, setToast] = useState<ToastState>(null)
  const toastTimer = useRef<ReturnType<typeof setTimeout> | null>(null)
  const showToast = useCallback((message: string) => {
    if (toastTimer.current) clearTimeout(toastTimer.current)
    setToast({ message, id: Date.now() })
    toastTimer.current = setTimeout(() => setToast(null), 2400)
  }, [])
  useEffect(() => () => { if (toastTimer.current) clearTimeout(toastTimer.current) }, [])
  return <DataContext.Provider value={adapter}>
    <SettingsProvider adapter={adapter}>
      <I18nProvider>
        <ToastContext.Provider value={showToast}>
          {children}
          <ToastHost toast={toast} />
        </ToastContext.Provider>
      </I18nProvider>
    </SettingsProvider>
  </DataContext.Provider>
}

/* ------------------------------------------------------------------ *
 * Shared helpers
 * ------------------------------------------------------------------ */
const isEntityName = (value?: string): value is EntityName => Boolean(value && value in entities)
const errorMessage = (error: unknown) => error instanceof Error ? error.message : String(error)
const initials = (value: string) => value.trim().split(/\s+/).map((part) => part[0]).slice(0, 2).join('').toUpperCase() || '?'
const lookupName = (value: CrmValue) => toLookup(value)?.primaryName ?? ''
const segmentsOf = (pathname: string) => pathname.split('/').filter(Boolean)
const pad = (n: number) => String(n).padStart(2, '0')
const sameDay = (a: Date, b: Date) => a.getFullYear() === b.getFullYear() && a.getMonth() === b.getMonth() && a.getDate() === b.getDate()
const slug = (text: string) => text.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '')

const ENTITY_ICON: Record<EntityName, string> = {
  account: 'building', contact: 'people', task: 'check', phonecall: 'phone', email: 'mail', appointment: 'calendarDot', systemuser: 'person',
}
const LANG_LABELS: Record<Language, string> = { en: 'ENU', de: 'GER', es: 'ESP', ja: 'JPN' }

const stageLabel = (value: CrmValue) => value == null || value === '' ? '' : (pipeline.stageOptions[Number(value)] ?? '')
const listSubtitle = (name: EntityName, p: CrmProperties): string => {
  if (name === 'account') return [p.address1_city, p.telephone1].filter(Boolean).join(' \u00B7 ')
  if (name === 'contact') return [p.jobtitle, lookupName(p.parentcustomerid)].filter(Boolean).join(' \u00B7 ')
  if (name === 'appointment') return [p.location, lookupName(p.regardingobjectid)].filter(Boolean).join(' \u00B7 ')
  return lookupName(p.regardingobjectid)
}
const listMeta = (name: EntityName, p: CrmProperties, language: Language): string => {
  if (name === 'account') return stageLabel(p.accountcategorycode)
  if (name === 'contact') return String(p.mobilephone ?? p.emailaddress1 ?? '')
  if (name === 'task' || name === 'phonecall') return formatDate(p.scheduledend, language)
  if (name === 'email') return formatDate(p.createdon, language)
  if (name === 'appointment') return formatDate(p.scheduledstart, language)
  return ''
}
const abbreviateMoney = (n: number, language: Language) => {
  const symbol = '\u20AC'
  if (Math.abs(n) >= 1000) {
    const div = Math.abs(n) >= 1_000_000 ? 1_000_000 : 1000
    return symbol + (n / div).toLocaleString(language, { maximumFractionDigits: 1 }) + (div === 1_000_000 ? 'M' : 'K')
  }
  return symbol + n.toLocaleString(language, { maximumFractionDigits: 0 })
}
const durationLabel = (start: CrmValue, end: CrmValue) => {
  if (!start || !end) return ''
  const a = new Date(String(start))
  const b = new Date(String(end))
  if (Number.isNaN(a.getTime()) || Number.isNaN(b.getTime()) || b <= a) return ''
  const mins = Math.round((b.getTime() - a.getTime()) / 60000)
  if (mins < 60) return `${mins} min`
  const h = Math.floor(mins / 60)
  const m = mins % 60
  return m ? `${h}h ${m}m` : `${h}h`
}
const dowLabels = (language: Language) => Array.from({ length: 7 }, (_, i) => new Date(2024, 0, i + 1).toLocaleDateString(language, { weekday: 'short' }))
const headerTitle = (screen: string, seg: string[]) => {
  if (screen === 'list') return isEntityName(seg[1]) ? entities[seg[1]].displayName : ''
  if (screen === 'form') return isEntityName(seg[1]) ? (seg[2] ? entities[seg[1]].singular : `New ${entities[seg[1]].singular}`) : ''
  if (screen === 'calendar') return 'Calendar'
  if (screen === 'dashboard') return 'Dashboard'
  if (screen === 'settings') return 'Settings'
  if (screen === 'upsell') return 'Do more with Resco'
  return 'Sales CRM'
}

/* ------------------------------------------------------------------ *
 * Lucide stroke icons (ISC) — inline so styling inherits currentColor
 * ------------------------------------------------------------------ */
const ICON_PATHS: Record<string, ReactNode> = {
  home: <><path d="m3 9 9-7 9 7v11a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2z" /><polyline points="9 22 9 12 15 12 15 22" /></>,
  building: <><path d="M6 22V4a2 2 0 0 1 2-2h8a2 2 0 0 1 2 2v18Z" /><path d="M6 12H4a2 2 0 0 0-2 2v6a2 2 0 0 0 2 2h2" /><path d="M18 9h2a2 2 0 0 1 2 2v9a2 2 0 0 1-2 2h-2" /><path d="M10 6h4" /><path d="M10 10h4" /><path d="M10 14h4" /><path d="M10 18h4" /></>,
  person: <><path d="M19 21v-2a4 4 0 0 0-4-4H9a4 4 0 0 0-4 4v2" /><circle cx="12" cy="7" r="4" /></>,
  people: <><path d="M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2" /><circle cx="9" cy="7" r="4" /><path d="M22 21v-2a4 4 0 0 0-3-3.87" /><path d="M16 3.13a4 4 0 0 1 0 7.75" /></>,
  calendar: <><path d="M8 2v4" /><path d="M16 2v4" /><rect width="18" height="18" x="3" y="4" rx="2" /><path d="M3 10h18" /></>,
  calendarDot: <><path d="M8 2v4" /><path d="M16 2v4" /><rect width="18" height="18" x="3" y="4" rx="2" /><path d="M3 10h18" /><path d="m9 16 2 2 4-4" /></>,
  check: <><path d="m9 11 3 3L22 4" /><path d="M21 12v7a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h11" /></>,
  phone: <path d="M22 16.92v3a2 2 0 0 1-2.18 2 19.79 19.79 0 0 1-8.63-3.07 19.5 19.5 0 0 1-6-6 19.79 19.79 0 0 1-3.07-8.67A2 2 0 0 1 4.11 2h3a2 2 0 0 1 2 1.72 12.84 12.84 0 0 0 .7 2.81 2 2 0 0 1-.45 2.11L8.09 9.91a16 16 0 0 0 6 6l1.27-1.27a2 2 0 0 1 2.11-.45 12.84 12.84 0 0 0 2.81.7A2 2 0 0 1 22 16.92z" />,
  mail: <><rect width="20" height="16" x="2" y="4" rx="2" /><path d="m22 7-8.97 5.7a1.94 1.94 0 0 1-2.06 0L2 7" /></>,
  chart: <><path d="M3 3v18h18" /><path d="M18 17V9" /><path d="M13 17V5" /><path d="M8 17v-3" /></>,
  clipboard: <><rect width="8" height="4" x="8" y="2" rx="1" ry="1" /><path d="M16 4h2a2 2 0 0 1 2 2v14a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2V6a2 2 0 0 1 2-2h2" /><path d="m9 14 2 2 4-4" /></>,
  spark: <path d="M9.937 15.5A2 2 0 0 0 8.5 14.063l-6.135-1.582a.5.5 0 0 1 0-.962L8.5 9.936A2 2 0 0 0 9.937 8.5l1.582-6.135a.5.5 0 0 1 .963 0L14.063 8.5A2 2 0 0 0 15.5 9.937l6.135 1.581a.5.5 0 0 1 0 .964L15.5 14.063a2 2 0 0 0-1.437 1.437l-1.582 6.135a.5.5 0 0 1-.963 0z" />,
  sync: <><path d="M21 12a9 9 0 0 0-9-9 9.75 9.75 0 0 0-6.74 2.74L3 8" /><path d="M3 3v5h5" /><path d="M3 12a9 9 0 0 0 9 9 9.75 9.75 0 0 0 6.74-2.74L21 16" /><path d="M16 16h5v5" /></>,
  gear: <><path d="M12.22 2h-.44a2 2 0 0 0-2 2v.18a2 2 0 0 1-1 1.73l-.43.25a2 2 0 0 1-2 0l-.15-.08a2 2 0 0 0-2.73.73l-.22.38a2 2 0 0 0 .73 2.73l.15.1a2 2 0 0 1 1 1.72v.51a2 2 0 0 1-1 1.74l-.15.09a2 2 0 0 0-.73 2.73l.22.38a2 2 0 0 0 2.73.73l.15-.08a2 2 0 0 1 2 0l.43.25a2 2 0 0 1 1 1.73V20a2 2 0 0 0 2 2h.44a2 2 0 0 0 2-2v-.18a2 2 0 0 1 1-1.73l.43-.25a2 2 0 0 1 2 0l.15.08a2 2 0 0 0 2.73-.73l.22-.39a2 2 0 0 0-.73-2.73l-.15-.08a2 2 0 0 1-1-1.74v-.5a2 2 0 0 1 1-1.74l.15-.09a2 2 0 0 0 .73-2.73l-.22-.38a2 2 0 0 0-2.73-.73l-.15.08a2 2 0 0 1-2 0l-.43-.25a2 2 0 0 1-1-1.73V4a2 2 0 0 0-2-2z" /><circle cx="12" cy="12" r="3" /></>,
}
function Icon({ name }: { name: string }) {
  return <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round">{ICON_PATHS[name]}</svg>
}

function StateBox({ kind, message, action }: { kind: 'empty' | 'loading' | 'error'; message: string; action?: ReactNode }) {
  if (kind === 'loading') return <div className="loading">{message}</div>
  return <div className="empty" role={kind === 'error' ? 'alert' : undefined}>{message}{action}</div>
}

function useDebounced<T>(value: T, delay = 350) {
  const [debounced, setDebounced] = useState(value)
  useEffect(() => { const timer = setTimeout(() => setDebounced(value), delay); return () => clearTimeout(timer) }, [delay, value])
  return debounced
}

/* ------------------------------------------------------------------ *
 * Shell: header + bottom navigation
 * ------------------------------------------------------------------ */
function Header() {
  const location = useLocation()
  const navigate = useNavigate()
  const adapter = useData()
  const [syncing, setSyncing] = useState(false)
  const seg = segmentsOf(location.pathname)
  const screen = seg[0] || 'home'
  const isHome = screen === 'home'
  const showNew = screen === 'list' || screen === 'calendar'
  const doSync = async () => {
    if (syncing) return
    setSyncing(true)
    try {
      await adapter.synchronize()
    } catch (error) {
      // Matches the vanilla app's error handling (www/js/app.js triggerSync):
      // a genuine failure to even start the sync (e.g. bridge unavailable)
      // is surfaced with a plain alert, not a custom banner.
      alert(`Could not start synchronization: ${error instanceof Error ? error.message : String(error)}`)
    } finally {
      setSyncing(false)
    }
  }
  const onNew = () => {
    if (screen === 'list' && seg[1]) navigate(`/form/${seg[1]}`)
    else if (screen === 'calendar') navigate('/form/appointment')
  }
  return <header id="app-header">
    <button id="btn-back" type="button" className={`hdr-btn${isHome ? ' hidden' : ''}`} aria-label="Back" onClick={() => history.back()}>{'\u2190'}</button>
    <h1 id="app-title">{headerTitle(screen, seg)}</h1>
    <button id="btn-sync" type="button" className={`hdr-btn${isHome ? '' : ' hidden'}${syncing ? ' syncing' : ''}`} aria-label="Synchronize" disabled={syncing} onClick={() => void doSync()}><Icon name="sync" /></button>
    <button id="btn-settings" type="button" className={`hdr-btn${isHome ? '' : ' hidden'}`} aria-label="Settings" onClick={() => navigate('/settings')}><Icon name="gear" /></button>
    <button id="btn-new" type="button" className={`hdr-btn${showNew ? '' : ' hidden'}`} aria-label="New" onClick={onNew}>+</button>
  </header>
}

const NAV_ITEMS = [
  { to: '/home', icon: 'home', key: 'nav_home', match: (s: string[]) => s[0] === 'home' || !s[0] },
  { to: '/calendar/agenda', icon: 'calendar', key: 'nav_calendar', match: (s: string[]) => s[0] === 'calendar' },
  { to: '/list/account', icon: 'building', key: 'nav_accounts', match: (s: string[]) => (s[0] === 'list' || s[0] === 'form') && s[1] === 'account' },
  { to: '/dashboard', icon: 'chart', key: 'nav_dashboard', match: (s: string[]) => s[0] === 'dashboard' },
] as const

function BottomNav() {
  const { t } = useI18n()
  const location = useLocation()
  const seg = segmentsOf(location.pathname)
  return <nav id="app-nav">
    {NAV_ITEMS.map((item) => <Link key={item.to} to={item.to} className={`nav-item${item.match(seg) ? ' active' : ''}`}>
      <span className="nav-ico"><Icon name={item.icon} /></span>
      <span className="nav-lbl">{t(item.key)}</span>
    </Link>)}
  </nav>
}

function AppRoutes() {
  return <div id="app">
    <Header />
    <main id="app-main">
      <Routes>
        <Route path="/home" element={<HomePage />} />
        <Route path="/dashboard" element={<DashboardPage />} />
        <Route path="/list/:entity" element={<ListPage />} />
        <Route path="/form/:entity/:id?" element={<FormPage />} />
        <Route path="/calendar/:view/:date?" element={<CalendarPage />} />
        <Route path="/settings" element={<SettingsPage />} />
        <Route path="/upsell" element={<UpsellPage />} />
        <Route path="*" element={<Navigate to="/home" replace />} />
      </Routes>
    </main>
    <BottomNav />
  </div>
}

/* ------------------------------------------------------------------ *
 * Dashboard
 * ------------------------------------------------------------------ */
function DashboardPage() {
  const adapter = useData()
  const [metricAppointments, setMetricAppointments] = useState<CrmRecord[] | null>(null)
  const [error, setError] = useState('')

  useEffect(() => {
    adapter.query('appointment', { columns: ['scheduledstart', 'scheduledend', 'actualend', 'statecode'], pageSize: 1000 })
      .then(setMetricAppointments)
      .catch((cause) => setError(errorMessage(cause)))
  }, [adapter])

  if (error) return <StateBox kind="error" message={error} />
  
  return <div className="page fade-in">
    <AppointmentMetricsCard rows={metricAppointments} />
  </div>
}

/* ------------------------------------------------------------------ *
 * Home
 * ------------------------------------------------------------------ */
type Dashboard = { accounts: number; pipeline: number; upcoming: number; today: CrmRecord[] }
function HomePage() {
  const adapter = useData()
  const { language, t } = useI18n()
  const [dashboard, setDashboard] = useState<Dashboard | null>(null)
  const [error, setError] = useState('')
  const now = new Date()
  useEffect(() => {
    const start = new Date()
    const dayStart = new Date(); dayStart.setHours(0, 0, 0, 0)
    const dayEnd = addDays(dayStart, 1)
    const weekEnd = addDays(start, 8)
    void Promise.all([
      adapter.query('account', { columns: ['creditlimit', 'statecode'], pageSize: 500 }),
      adapter.query('appointment', { conditions: [{ field: 'scheduledstart', op: 'ge', value: start }, { field: 'scheduledstart', op: 'lt', value: weekEnd }], pageSize: 500 }),
      adapter.query('appointment', { conditions: [{ field: 'scheduledstart', op: 'ge', value: dayStart }, { field: 'scheduledstart', op: 'lt', value: dayEnd }], orderBy: 'scheduledstart', pageSize: 50 }),
    ]).then(([accounts, upcoming, today]) => setDashboard({
      accounts: accounts.filter((row) => row.properties.statecode == null || row.properties.statecode === 0).length,
      pipeline: accounts.reduce((sum, row) => sum + Number(row.properties.creditlimit ?? 0), 0),
      upcoming: upcoming.length, today,
    })).catch((cause) => setError(errorMessage(cause)))
  }, [adapter])
  const today = dashboard?.today ?? []
  const nextId = today.find((row) => new Date(String(row.properties.scheduledstart)).getTime() >= Date.now())?.id
  const nextRow = today.find((row) => row.id === nextId)
  const timeStr = (value: CrmValue) => new Date(String(value)).toLocaleTimeString(language, { hour: '2-digit', minute: '2-digit' })
  const nextText = dashboard ? (today.length ? (nextRow ? `${t('home_next')}${timeStr(nextRow.properties.scheduledstart)}` : t('home_all_done')) : '') : ''
  const hour = now.getHours()
  const greeting = hour < 12 ? t('greeting_morning') : hour < 18 ? t('greeting') : t('greeting_evening')
  const tileSub = (tile: typeof homeTiles[number]) => {
    if (!dashboard) return '\u00A0'
    if (tile.kind === 'calendar') return `${today.length} today`
    if (tile.entity === 'account') return `${dashboard.accounts} records`
    if (tile.entity === 'appointment') return `${dashboard.upcoming} upcoming`
    return '\u00A0'
  }
  return <>
    <div className="home-hello">
      <div className="home-hello-kicker">{now.toLocaleDateString(language, { weekday: 'long', day: 'numeric', month: 'long' })}</div>
      <div className="home-hello-title">{greeting}</div>
    </div>
    <div className="route-card">
      <div className="route-hdr">
        <div>
          <div className="route-kicker">{t('home_visits_kicker')}</div>
          <div className="route-count"><span>{dashboard ? today.length : '\u2013'}</span>{nextText && <small>{nextText}</small>}</div>
        </div>
        <Link className="route-open" to={`/calendar/day/${toDateKey(now)}`}>{t('btn_open_day')}</Link>
      </div>
      <div className="route-list">
        {error
          ? <div className="route-empty" role="alert">Dashboard unavailable. {error}</div>
          : !dashboard
            ? <div className="route-empty">Loading today’s plan…</div>
            : today.length === 0
              ? <div className="route-empty">No visits scheduled today.<Link className="route-plan" to={`/form/appointment?start=${toDateKey(now)}`}>{t('btn_schedule')}</Link></div>
              : today.map((row) => {
                const end = row.properties.scheduledend ? new Date(String(row.properties.scheduledend)) : null
                const done = Boolean(end && end.getTime() < Date.now())
                const isNext = row.id === nextId && !done
                const sub = [lookupName(row.properties.regardingobjectid), row.properties.location].filter(Boolean).join(' \u00B7 ')
                return <Link className={`route-stop${done ? ' done' : ''}${isNext ? ' next' : ''}`} to={`/form/appointment/${row.id}`} key={row.id}>
                  <div className="route-dot-col"><div className="route-dot" /></div>
                  <div className="route-time">{timeStr(row.properties.scheduledstart)}</div>
                  <div className="route-body">
                    <div className="route-title-row"><div className="route-title">{String(row.properties.subject ?? '(no subject)')}</div>{isNext && <span className="route-tag">{t('home_next_tag')}</span>}</div>
                    <div className="route-loc">{sub}</div>
                  </div>
                  <div className="route-chev">{'\u203A'}</div>
                </Link>
              })}
      </div>
    </div>
    <div className="kpi-strip">
      <div className="kpi kpi-accent"><div className="kpi-num">{dashboard ? abbreviateMoney(dashboard.pipeline, language) : '\u2014'}</div><div className="kpi-lbl">{t('home_kpi_pipeline')}</div></div>
      <div className="kpi"><div className="kpi-num">{dashboard?.accounts ?? '\u2013'}</div><div className="kpi-lbl">{t('home_kpi_accounts')}</div></div>
      <div className="kpi"><div className="kpi-num">{dashboard?.upcoming ?? '\u2013'}</div><div className="kpi-lbl">{t('home_kpi_upcoming')}</div></div>
    </div>
    <div className="sec-title"><h2>{t('home_workspace')}</h2></div>
    <div className="tiles">{homeTiles.map((tile) => {
      const entity = tile.kind === 'entity' ? entities[tile.entity] : null
      const to = entity ? `/list/${entity.logicalName}` : '/calendar/agenda'
      const iconName = entity ? ENTITY_ICON[entity.logicalName] : 'calendar'
      const color = entity?.color ?? '#0E8074'
      const tint = entity?.tint ?? '#E4F3F0'
      const label = entity?.displayName ?? 'Calendar'
      return <Link className="tile" data-tile={tile.kind === 'entity' ? tile.entity : 'calendar'} style={{ background: tint }} to={to} key={to}>
        <span className="tile-icon" style={{ background: '#FFFFFF', color }}><Icon name={iconName} /></span>
        <div className="tile-label">{label}</div>
        <div className="tile-sub">{tileSub(tile)}</div>
      </Link>
    })}</div>
    <Link className="promo-banner" to="/upsell">
      <span className="promo-ico"><Icon name="clipboard" /></span>
      <div className="promo-body"><div className="promo-title">{t('promo_title')}</div><div className="promo-text">{t('promo_text')}</div></div>
      <span className="promo-cta">{t('promo_cta')}</span>
    </Link>
  </>
}

const CHART_W = 320
const CHART_H = 120

function MetricsLineChart({ values, labels, activeIndex, tip }: {
  values: number[]
  labels: string[]
  activeIndex: number
  tip: string
}) {
  const { line, area, points } = useMemo(() => smoothLinePath(values, CHART_W, CHART_H), [values])
  const active = points[activeIndex] ?? points[points.length - 1]
  const tipX = active ? Math.min(CHART_W - 52, Math.max(52, active.x)) : CHART_W / 2
  return <div className="metrics-chart" aria-label={tip}>
    <svg className="metrics-svg" viewBox={`0 0 ${CHART_W} ${CHART_H}`} preserveAspectRatio="none" role="img">
      <defs>
        <linearGradient id="metricsFill" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stopColor="#0066CC" stopOpacity="0.28" />
          <stop offset="100%" stopColor="#0066CC" stopOpacity="0" />
        </linearGradient>
      </defs>
      {area && <path d={area} fill="url(#metricsFill)" />}
      {line && <path d={line} fill="none" stroke="#0066CC" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round" vectorEffect="non-scaling-stroke" />}
      {active && <>
        <line x1={active.x} y1={active.y} x2={active.x} y2={CHART_H} stroke="rgba(0,102,204,.18)" strokeWidth="1.5" strokeDasharray="3 3" vectorEffect="non-scaling-stroke" />
        <circle cx={active.x} cy={active.y} r="5.5" fill="#fff" stroke="#0066CC" strokeWidth="2.5" vectorEffect="non-scaling-stroke" />
      </>}
    </svg>
    {active && <div className="metrics-tip" style={{ left: `${(tipX / CHART_W) * 100}%` }}>{tip}</div>}
    <div className="metrics-axis">
      {labels.map((label, index) => <span key={`${label}-${index}`}>{label}</span>)}
    </div>
  </div>
}

function AppointmentMetricsCard({ rows }: { rows: CrmRecord[] | null }) {
  const { language, t } = useI18n()
  const [period, setPeriod] = useState<MetricsPeriod>('monthly')
  const [focus, setFocus] = useState<number | null>(null)
  const metrics = useMemo(() => rows ? buildAppointmentMetrics(rows, period) : null, [period, rows])
  const values = metrics?.buckets.map((bucket) => bucket.completed) ?? []
  const labels = metrics?.buckets.map((bucket) => metricBucketLabel(bucket, period, language)) ?? []
  const activeIndex = focus ?? (values.length ? values.length - 1 : 0)
  const activeValue = values[activeIndex] ?? 0
  const activeBucket = metrics?.buckets[activeIndex]
  const delta = !metrics
    ? '\u00A0'
    : metrics.percentChange == null
      ? (metrics.current.completed ? t('metrics_new_period') : t('metrics_no_change'))
      : <>
        <span className={metrics.percentChange >= 0 ? 'metrics-delta-up' : 'metrics-delta-down'}>
          {metrics.percentChange >= 0 ? '+' : ''}{metrics.percentChange}%
        </span>
        {' '}{t('metrics_vs_previous')}
      </>
  const periods: { id: MetricsPeriod; label: string }[] = [
    { id: 'daily', label: t('metrics_daily') },
    { id: 'weekly', label: t('metrics_weekly') },
    { id: 'monthly', label: t('metrics_monthly') },
  ]
  return <section className="card metrics-card" aria-labelledby="appointment-metrics-title">
    <div className="cal-tabs metrics-tabs">
      {periods.map((item) => <button type="button" className={`cal-tab${period === item.id ? ' active' : ''}`} onClick={() => { setPeriod(item.id); setFocus(null) }} key={item.id}>{item.label}</button>)}
    </div>
    <div className="metrics-summary">
      <Link to={activeBucket ? `/list/appointment?metric=completed&period=${period}&start=${activeBucket.start.toISOString()}` : '#'} className="metric-link" style={{ textDecoration: 'none', color: 'inherit', display: 'block' }}>
        <div className="metrics-label" id="appointment-metrics-title">{t('metrics_completed')}</div>
        <div className="metrics-total">{activeBucket?.completed ?? '\u2014'}</div>
      </Link>
      <div className="metrics-secondary">
        <Link to={activeBucket ? `/list/appointment?metric=open&period=${period}&start=${activeBucket.start.toISOString()}` : '#'} className="metric-link" style={{ textDecoration: 'none', color: 'inherit', display: 'block' }}>
          <span>{t('metrics_open')}</span><strong>{activeBucket?.open ?? '\u2014'}</strong>
        </Link>
        <Link to={activeBucket ? `/list/appointment?metric=canceled&period=${period}&start=${activeBucket.start.toISOString()}` : '#'} className="metric-link" style={{ textDecoration: 'none', color: 'inherit', display: 'block' }}>
          <span>{t('metrics_canceled')}</span><strong>{activeBucket?.canceled ?? '\u2014'}</strong>
        </Link>
      </div>
    </div>
    <div className="metrics-delta">{delta}</div>
    {metrics && <div className="metrics-trend" aria-label={t('metrics_trend')}>
      <MetricsLineChart
        values={values}
        labels={labels}
        activeIndex={activeIndex}
        tip={`${activeValue} ${t('metrics_tip_completed')}`}
      />
      <div className="metrics-hit">
        {metrics.buckets.map((_, index) => <button type="button" key={index} aria-label={labels[index]} onClick={() => setFocus(index)} />)}
      </div>
    </div>}
  </section>
}

/* ------------------------------------------------------------------ *
 * List
 * ------------------------------------------------------------------ */
type StoredList = { search: string; filterId: string; page: number; rows: CrmRecord[]; hasMore: boolean }
const listState = new Map<EntityName, StoredList>()
function ListPage() {
  const { entity: name } = useParams()
  const [params] = useSearchParams()
  const navigate = useNavigate()
  const adapter = useData()
  const { language } = useI18n()
  const entity = isEntityName(name) ? entities[name] : null
  const key = entity?.logicalName
  
  const metric = params.get('metric')
  const metricStart = params.get('start')
  const metricPeriod = params.get('period')
  
  const stored = key && !metric ? listState.get(key) : undefined
  const [search, setSearch] = useState(stored?.search ?? '')
  const [filterId, setFilter] = useState(metric ? 'metric' : (stored?.filterId ?? 'all'))
  
  const activeFilters = useMemo(() => {
    if (!entity) return []
    const base = [...entity.list.filters]
    if (metric && metricStart && metricPeriod) {
      base.push({
        id: 'metric',
        label: `Filtered (${metric})`,
        conditions: () => {
          const from = new Date(metricStart)
          const to = shiftPeriod(from, metricPeriod as MetricsPeriod, 1)
          const dateField = (metric === 'completed' || metric === 'canceled') ? 'actualend' : 'scheduledstart'
          const c: Condition[] = [{ field: dateField, op: 'ge', value: from }, { field: dateField, op: 'lt', value: to }]
          if (metric === 'completed') c.push({ field: 'statecode', op: 'eq', value: 1 })
          else if (metric === 'canceled') c.push({ field: 'statecode', op: 'eq', value: 2 })
          else c.push({ field: 'statecode', op: 'in', value: [0, 3] })
          return c
        }
      })
    }
    return base
  }, [entity, metric, metricStart, metricPeriod])

  const [rows, setRows] = useState(stored?.rows ?? [])
  const [page, setPage] = useState(stored?.page ?? 1)
  const [hasMore, setHasMore] = useState(stored?.hasMore ?? true)
  const [status, setStatus] = useState<'loading' | 'ready' | 'error'>('loading')
  const [error, setError] = useState('')
  const [selectMode, setSelectMode] = useState(false)
  const [selected, setSelected] = useState<Set<string>>(new Set())
  const debouncedSearch = useDebounced(search)
  const load = useCallback(async (targetPage: number, append: boolean) => {
    if (!key) return
    setStatus('loading')
    try {
      const next = await adapter.query(key, { columns: entities[key].list.columns, search: debouncedSearch, searchFields: entities[key].list.searchFields, conditions: resolveFilterConditions(activeFilters, filterId), orderBy: entities[key].list.orderBy, desc: entities[key].list.desc, page: targetPage, pageSize: listPageSize })
      setRows((current) => append ? [...current, ...next] : next)
      setHasMore(next.length === listPageSize)
      setStatus('ready')
    } catch (cause) { setError(errorMessage(cause)); setStatus('error') }
  }, [adapter, debouncedSearch, filterId, key, activeFilters])
  useEffect(() => { setPage(1); void load(1, false) }, [load])
  useEffect(() => { if (key) listState.set(key, { search, filterId, page, rows, hasMore }) }, [filterId, hasMore, key, page, rows, search])
  if (!entity) return <Navigate to="/home" replace />
  const toggle = (id: string) => setSelected((current) => {
    const next = new Set(current)
    if (next.has(id)) next.delete(id); else next.add(id)
    return next
  })
  const bulkDelete = async () => {
    if (!selected.size || !confirm(`Delete ${selected.size} record(s)? This cannot be undone.`)) return
    await Promise.all([...selected].map((id) => adapter.delete(entity.logicalName, id)))
    setSelected(new Set()); setSelectMode(false); setPage(1); await load(1, false)
  }
  const rowNode = (row: CrmRecord) => {
    const title = String(row.properties[entity.primaryField] ?? '(untitled)')
    const media = entity.logicalName === 'account' || entity.logicalName === 'contact'
      ? <span className="row-avatar" style={{ background: entity.tint, color: entity.color }}>{initials(title)}</span>
      : <span className="row-icon" style={{ background: entity.tint, color: entity.color }}><Icon name={ENTITY_ICON[entity.logicalName]} /></span>
    const body = <>
      <div className="row-body"><div className="row-title">{title}</div><div className="row-sub">{listSubtitle(entity.logicalName, row.properties)}</div></div>
      <div className="row-meta">{listMeta(entity.logicalName, row.properties, language)}</div>
    </>
    return selectMode
      ? <button type="button" className="list-row" onClick={() => toggle(row.id)} key={row.id}><div className={`row-check${selected.has(row.id) ? ' on' : ''}`} />{media}{body}</button>
      : <Link className="list-row" to={`/form/${entity.logicalName}/${row.id}`} key={row.id}>{media}{body}<div className="row-chev">{'\u203A'}</div></Link>
  }
  const onFilterClick = (id: string) => {
    if (metric) navigate(`/list/${entity?.logicalName}`, { replace: true })
    setFilter(id)
  }

  return <>
    <div className="searchbar">
      <input value={search} onChange={(event) => setSearch(event.target.value)} placeholder={`Search ${entity.displayName.toLowerCase()}…`} />
      <button type="button" className={`select-btn${selectMode ? ' active' : ''}`} onClick={() => { setSelectMode(!selectMode); setSelected(new Set()) }}>{selectMode ? 'Cancel' : 'Select'}</button>
    </div>
    <div className="chips">{activeFilters.map((filter) => <button type="button" className={`chip${filterId === filter.id ? ' active' : ''}`} onClick={() => onFilterClick(filter.id)} key={filter.id}>{filter.label}</button>)}</div>
    <div className="list">
      {status === 'loading' && rows.length === 0 && <StateBox kind="loading" message="Loading records…" />}
      {status === 'error' && <StateBox kind="error" message={`Could not load records. ${error}`} action={<button type="button" onClick={() => void load(page, false)}>Retry</button>} />}
      {status === 'ready' && rows.length === 0 && <StateBox kind="empty" message="No records match this view." />}
      {rows.map(rowNode)}
    </div>
    {hasMore && status !== 'error' && <button type="button" className="load-more" onClick={() => { const next = page + 1; setPage(next); void load(next, true) }}>Load more</button>}
    {selectMode && <div className="bulkbar"><span className="bulk-count">{selected.size} selected</span><button type="button" className="bulk-del" disabled={!selected.size} onClick={() => void bulkDelete()}>Delete</button></div>}
  </>
}

/* ------------------------------------------------------------------ *
 * Form
 * ------------------------------------------------------------------ */
const inputDate = (value: CrmValue) => {
  if (!value) return ''
  const date = value instanceof Date ? value : new Date(String(value))
  const offset = date.getTimezoneOffset() * 60000
  return Number.isNaN(date.getTime()) ? '' : new Date(date.getTime() - offset).toISOString().slice(0, 16)
}
function FormPage() {
  const { entity: name, id } = useParams()
  const [params] = useSearchParams()
  const navigate = useNavigate()
  const adapter = useData()
  const showToast = useToast()
  const { t } = useI18n()
  const entity = isEntityName(name) ? entities[name] : null
  const [record, setRecord] = useState<CrmRecord | null>(null)
  const [values, setValues] = useState<CrmProperties>({})
  const [status, setStatus] = useState<'loading' | 'ready' | 'saving' | 'error'>(id ? 'loading' : 'ready')
  const [error, setError] = useState('')
  const [picker, setPicker] = useState<FieldConfig | null>(null)
  const fields = useMemo(() => entity?.form.sections.flatMap((section) => section.fields) ?? [], [entity])
  useEffect(() => {
    if (!entity) return
    if (id) void adapter.load(entity.logicalName, id).then((row) => { setRecord(row); setValues(row.properties); setStatus('ready') }).catch((cause) => { setError(errorMessage(cause)); setStatus('error') })
    else {
      const next: CrmProperties = {}
      const regarding = params.get('regarding')
      const regardingName = params.get('regardingName')
      if (regarding) next[entity.logicalName === 'contact' ? 'parentcustomerid' : 'regardingobjectid'] = { id: regarding, entityName: 'account', primaryName: regardingName ?? '' }
      if (entity.logicalName === 'appointment') {
        const start = params.get('start')
        const begin = start ? new Date(`${start}T09:00`) : new Date(Date.now() + 3600000)
        next.scheduledstart = begin; next.scheduledend = new Date(begin.getTime() + 3600000)
      }
      setValues(next)
    }
  }, [adapter, entity, id, params])
  if (!entity || entity.logicalName === 'systemuser') return <Navigate to="/home" replace />
  const setValue = (field: string, value: CrmValue) => setValues((current) => ({ ...current, [field]: value }))
  const save = async (event: FormEvent) => {
    event.preventDefault()
    const missing = validateForm(fields, values)
    if (missing.length) { setError(`Please fill in: ${missing.join(', ')}`); return }
    // entity-level cross-field validation (e.g. start <= end) — catch bad data before
    // it ever reaches sync, where the server would only reject it later.
    if (entity.form.validate) {
      const merged = { ...record?.properties, ...values }
      const errKey = entity.form.validate(merged)
      if (errKey) { setError(t(errKey as Parameters<typeof t>[0])); return }
    }
    setStatus('saving'); setError('')
    try {
      const payload = { ...values }
      if (entity.logicalName === 'appointment' && Number(values.statecode) !== Number(record?.properties.statecode)) {
        const state = Number(values.statecode)
        // Standard Appointment status reasons: Free (Open)=1,
        // Completed=3, Canceled=4. Dataverse validates state/status pairs.
        payload.statuscode = ({ 0: 1, 1: 3, 2: 4 } as Record<number, number>)[state]
        if (state === 1) payload.actualend = new Date()
      }
      const saved = await adapter.save(entity.logicalName, id, payload)
      setRecord(saved)
      setValues(saved.properties)
      setStatus('ready')
      showToast(`${entity.singular} saved`)
      navigate(`/form/${entity.logicalName}/${saved.id}`, { replace: true })
    }
    catch (cause) { setError(errorMessage(cause)); setStatus('ready') }
  }
  if (status === 'loading') return <div className="loading">Loading record…</div>
  if (status === 'error' && !record) return <div className="empty">Could not load record. {error}</div>
  return <>
    {id && <div className="rec-banner">
      <span className="rec-icon"><Icon name={ENTITY_ICON[entity.logicalName]} /></span>
      <div><div className="rec-name">{String(values[entity.primaryField] ?? entity.singular)}</div><div className="rec-type">{entity.singular}</div></div>
    </div>}
    {id && entity.logicalName === 'account' && <AiSummary accountId={id} />}
    <form onSubmit={(event) => void save(event)}>
      {entity.form.sections.map((section) => section.fields.length
        ? <div className="form-section" key={section.label}><div className="card"><h2>{section.label}</h2>
          {section.fields.map((field) => <FieldEditor
            key={field.name}
            field={field}
            value={values[field.name]}
            readOnly={field.name === 'statecode' && (Number(record?.properties.statecode) === 1 || Number(record?.properties.statecode) === 2)}
            onChange={(value) => setValue(field.name, value)}
            onLookup={() => setPicker(field)}
          />)}
        </div></div>
        : null)}
      {error && <div className="inline-error" role="alert">{error}</div>}
      <button className="btn-primary" disabled={status === 'saving'}>{status === 'saving' ? 'Saving…' : 'Save'}</button>
    </form>
    {id && entity.logicalName === 'account' && <AccountRelated accountId={id} accountName={String(values.name ?? '')} />}
    {picker?.targets && <LookupPicker targets={picker.targets} onClose={() => setPicker(null)} onSelect={(lookup) => {
      setValue(picker.name, lookup); setPicker(null)
      if (entity.logicalName === 'appointment' && lookup.entityName === 'account' && !values.location) void adapter.load('account', lookup.id).then((account) => setValue('location', [account.properties.address1_line1, account.properties.address1_city, account.properties.address1_postalcode].filter(Boolean).join(', ')))
    }} />}
  </>
}
function FieldEditor({ field, value, readOnly = false, onChange, onLookup }: { field: FieldConfig; value: CrmValue; readOnly?: boolean; onChange: (value: CrmValue) => void; onLookup: () => void }) {
  const id = `field-${field.name}`
  const label = <label htmlFor={id}>{field.label}{field.required && <span className="req"> *</span>}</label>
  const activityStatusLabel = (optionSets.activity_statecode as Record<number, string>)[Number(value)]
  if (field.type === 'readonly' || readOnly) return <div className="form-field">{label}<div className="ro-value">{field.options?.[Number(value)] ?? activityStatusLabel ?? String(value ?? '\u2014')}</div></div>
  if (field.type === 'lookup') {
    const lookup = toLookup(value)
    if (!field.targets?.length) return <div className="form-field">{label}<div className="ro-value">{lookup?.primaryName ? <span className="lookup-chip">{lookup.primaryName}</span> : <span className="muted">{'\u2014'}</span>}</div></div>
    return <div className="form-field">{label}<div className="lookup-edit">
      {lookup
        ? <>
          <span className="lookup-chip lookup-chip-set">{lookup.primaryName || '(record)'}</span>
          <button id={id} type="button" className="lookup-btn" onClick={onLookup}>Change</button>
          <button type="button" className="lookup-btn lookup-clear" onClick={() => onChange(null)}>Clear</button>
        </>
        : <button id={id} type="button" className="lookup-btn lookup-choose" onClick={onLookup}>+ Select</button>}
    </div></div>
  }
  if (field.type === 'memo') return <div className="form-field">{label}<textarea id={id} value={String(value ?? '')} onChange={(event) => onChange(event.target.value || null)} /></div>
  if (field.type === 'picklist' || field.type === 'boolean') {
    const currentKey = value == null ? '' : String(value)
    const currentLabel = field.options?.[Number(value)] ?? activityStatusLabel
    const missingCurrent = field.type === 'picklist' && currentKey !== '' && !(currentKey in (field.options ?? {}))
    return <div className="form-field">{label}<select id={id} value={currentKey} onChange={(event) => onChange(event.target.value === '' ? null : field.type === 'boolean' ? event.target.value === 'true' : Number(event.target.value))}>
      <option value="">{'\u2014'}</option>
      {missingCurrent && <option value={currentKey} disabled>{currentLabel ?? currentKey}</option>}
      {field.type === 'boolean' ? <><option value="true">Yes</option><option value="false">No</option></> : Object.entries(field.options ?? {}).map(([optionKey, text]) => <option value={optionKey} key={optionKey}>{text}</option>)}
    </select></div>
  }
  const type = field.type === 'datetime' ? 'datetime-local' : field.type === 'money' ? 'number' : 'text'
  const display = field.type === 'datetime' ? inputDate(value) : String(value ?? '')
  return <div className="form-field">{label}<input id={id} type={type} step={field.type === 'money' ? '0.01' : undefined} value={display} onChange={(event) => onChange(!event.target.value ? null : field.type === 'datetime' ? new Date(event.target.value) : field.type === 'money' ? Number(event.target.value) : event.target.value)} /></div>
}
function LookupPicker({ targets, onSelect, onClose }: { targets: EntityName[]; onSelect: (lookup: Lookup) => void; onClose: () => void }) {
  const adapter = useData()
  const [target, setTarget] = useState(targets[0])
  const [search, setSearch] = useState('')
  const [rows, setRows] = useState<CrmRecord[]>([])
  const debounced = useDebounced(search, 300)
  useEffect(() => { const entity = entities[target]; void adapter.query(target, { columns: [entity.primaryField], search: debounced, searchFields: entity.list.searchFields, orderBy: entity.primaryField, pageSize: 30 }).then(setRows) }, [adapter, debounced, target])
  useEffect(() => { const escape = (event: KeyboardEvent) => { if (event.key === 'Escape') onClose() }; document.addEventListener('keydown', escape); return () => document.removeEventListener('keydown', escape) }, [onClose])
  return <div className="picker-overlay" onMouseDown={(event) => { if (event.target === event.currentTarget) onClose() }}>
    <div className="picker" role="dialog" aria-modal="true" aria-label="Select record">
      <div className="picker-hdr"><span className="picker-title">Select record</span><button type="button" className="picker-close" aria-label="Close" onClick={onClose}>{'\u2715'}</button></div>
      {targets.length > 1 && <div className="picker-targets">{targets.map((item) => <button type="button" className={`chip${target === item ? ' active' : ''}`} onClick={() => setTarget(item)} key={item}>{entities[item].singular}</button>)}</div>}
      <div className="searchbar picker-search"><input autoFocus value={search} onChange={(event) => setSearch(event.target.value)} placeholder="Search…" /></div>
      <div className="picker-list">
        {rows.map((row) => <button type="button" className="list-row picker-row" onClick={() => onSelect({ id: row.id, entityName: target, primaryName: String(row.properties[entities[target].primaryField] ?? '') })} key={row.id}>
          <span className="row-icon" style={{ background: entities[target].tint, color: entities[target].color }}><Icon name={ENTITY_ICON[target]} /></span>
          <div className="row-body"><div className="row-title">{String(row.properties[entities[target].primaryField] ?? '(untitled)')}</div></div>
        </button>)}
        {!rows.length && <div className="empty">No records found.</div>}
      </div>
    </div>
  </div>
}

function AccountRelated({ accountId, accountName }: { accountId: string; accountName: string }) {
  const adapter = useData()
  const { language } = useI18n()
  const [contacts, setContacts] = useState<CrmRecord[]>([])
  const [timeline, setTimeline] = useState<(CrmRecord & { dateField: string })[]>([])
  useEffect(() => {
    void adapter.query('contact', { conditions: [{ field: 'parentcustomerid', op: 'eq', value: accountId }], orderBy: 'fullname' }).then(setContacts)
    void Promise.all(timelineActivities.map(async (item) => (await adapter.query(item.entity, { conditions: [{ field: 'regardingobjectid', op: 'eq', value: accountId }], orderBy: item.dateField, desc: true, pageSize: 25 })).map((row) => ({ ...row, dateField: item.dateField })))).then((groups) => setTimeline(groups.flat().sort((a, b) => new Date(String(b.properties[b.dateField] ?? 0)).getTime() - new Date(String(a.properties[a.dateField] ?? 0)).getTime())))
  }, [accountId, adapter])
  const query = `?regarding=${accountId}&regardingName=${encodeURIComponent(accountName)}`
  const contactCfg = entities.contact
  return <>
    <div className="card">
      <div className="card-hdr"><h2>Contacts</h2><Link className="card-add" to={`/form/contact${query}`}>+ Add</Link></div>
      {contacts.length
        ? contacts.map((row) => <Link className="timeline-item" to={`/form/contact/${row.id}`} key={row.id}>
          <span className="tl-icon" style={{ background: contactCfg.tint, color: contactCfg.color }}><Icon name="people" /></span>
          <div className="tl-body"><div className="tl-title">{String(row.properties.fullname ?? '')}</div><div className="tl-sub">{String(row.properties.jobtitle ?? row.properties.emailaddress1 ?? '')}</div></div>
        </Link>)
        : <div className="empty pad-s">No contacts.</div>}
    </div>
    <div className="card">
      <div className="card-hdr"><h2>Activity Timeline</h2><div className="card-actions">
        <Link className="card-add" to={`/form/task${query}`}>+ Task</Link>
        <Link className="card-add" to={`/form/phonecall${query}`}>+ Call</Link>
        <Link className="card-add" to={`/form/appointment${query}`}>+ Appt</Link>
      </div></div>
      {timeline.length
        ? timeline.map((row) => {
          const cfg = entities[row.entityName as EntityName]
          return <Link className="timeline-item" to={`/form/${row.entityName}/${row.id}`} key={`${row.entityName}-${row.id}`}>
            <span className="tl-icon" style={{ background: cfg.tint, color: cfg.color }}><Icon name={ENTITY_ICON[row.entityName as EntityName]} /></span>
            <div className="tl-body"><div className="tl-title">{String(row.properties.subject ?? '(no subject)')}</div><div className="tl-sub">{cfg.singular}</div></div>
            <div className="tl-date">{formatDate(row.properties[row.dateField], language)}</div>
          </Link>
        })
        : <div className="empty pad-s">No activities yet.</div>}
    </div>
  </>
}

function AiResultItems({ items }: { items: { type: string; text: string }[] }) {
  const out: ReactNode[] = []
  let index = 0
  while (index < items.length) {
    const current = items[index]
    if (current.type === 'bullet') {
      const group: string[] = []
      while (index < items.length && items[index].type === 'bullet') { group.push(items[index].text); index++ }
      out.push(<ul key={`u${index}`}>{group.map((text, gi) => <li key={gi}>{text}</li>)}</ul>)
      continue
    }
    if (current.type === 'number') {
      const group: string[] = []
      while (index < items.length && items[index].type === 'number') { group.push(items[index].text); index++ }
      out.push(<ol key={`o${index}`}>{group.map((text, gi) => <li key={gi}>{text}</li>)}</ol>)
      continue
    }
    if (current.type === 'text' && current.text.trim()) out.push(<p key={`p${index}`}>{current.text}</p>)
    index++
  }
  return <>{out}</>
}
function AiResult({ markdown }: { markdown: string }) {
  const sections: { title: string; items: { type: string; text: string }[] }[] = []
  let current: { title: string; items: { type: string; text: string }[] } | null = null
  for (const block of markdownBlocks(markdown)) {
    if (block.type === 'heading') { current = { title: block.text, items: [] }; sections.push(current) }
    else { if (!current) { current = { title: '', items: [] }; sections.push(current) } current.items.push(block) }
  }
  return <>{sections.map((section, index) => <div className={`ai-section${section.title ? ` ai-sec-${slug(section.title)}` : ''}`} key={index}>{section.title && <h2>{section.title}</h2>}<AiResultItems items={section.items} /></div>)}</>
}
function AiSummary({ accountId }: { accountId: string }) {
  const adapter = useData()
  const { settings } = useSettings()
  const { language } = useI18n()
  const [mode, setMode] = useState<AiMode>('previsit')
  const [status, setStatus] = useState('')
  const [summary, setSummary] = useState('')
  const [error, setError] = useState('')
  const generate = async () => {
    setError(''); setSummary(''); setStatus('Gathering account and related CRM activity…')
    try {
      const data = await gatherAccountSnapshot(adapter, accountId, setStatus)
      setStatus('Generating grounded summary…')
      setSummary(await requestSummary(adapter, settings.apiKey, data, mode, language))
      setStatus('')
    } catch (cause) { setStatus(''); setError(errorMessage(cause)) }
  }
  return <div className="card ai-card">
    <div className="ai-head">
      <div>
        <span className="ai-badge"><span className="ai-badge-ico"><Icon name="spark" /></span>AI Summary</span>
        <h2>Account intelligence</h2>
      </div>
      {summary && <button type="button" className="ai-copy" onClick={() => void navigator.clipboard?.writeText(summary)}>Copy</button>}
    </div>
    <div className="ai-focus">
      <span className="ai-focus-lbl">Type</span>
      {(Object.keys(AI_MODES) as AiMode[]).map((item) => <button type="button" className={`ai-chip${mode === item ? ' selected' : ''}`} onClick={() => setMode(item)} key={item}>{AI_MODES[item].label}</button>)}
    </div>
    <button type="button" className="ai-generate" disabled={Boolean(status)} onClick={() => void generate()}>
      <span className="ai-gen-ico"><Icon name="spark" /></span>{status || (summary ? 'Regenerate summary' : 'Generate AI summary')}
    </button>
    {status && <div className="ai-loading visible"><div className="ai-spinner" /><div className="ai-step-main">{status}</div></div>}
    {error && <div className="ai-error visible">{error}</div>}
    {summary && <div className="ai-result-wrap visible"><div className="ai-result"><AiResult markdown={summary} /></div></div>}
  </div>
}

/* ------------------------------------------------------------------ *
 * Calendar
 * ------------------------------------------------------------------ */
function DateStrip({ anchor, groups, language, onPick }: { anchor: Date; groups: Record<string, CrmRecord[]>; language: Language; onPick: (date: Date) => void }) {
  const ref = useRef<HTMLDivElement>(null)
  const labels = dowLabels(language)
  const from = addDays(startOfDay(anchor), -3)
  const days = Array.from({ length: 15 }, (_, i) => addDays(from, i))
  useEffect(() => {
    const container = ref.current
    if (!container) return
    const selected = container.querySelector<HTMLElement>('.ds-day.selected')
    if (selected && typeof container.scrollTo === 'function') container.scrollTo({ left: selected.offsetLeft - container.clientWidth / 2 + selected.clientWidth / 2 })
  }, [anchor])
  return <div className="date-strip" ref={ref}>{days.map((d) => {
    const isSel = sameDay(d, anchor)
    const isToday = sameDay(d, new Date())
    const has = (groups[toDateKey(d)] ?? []).length > 0
    return <button type="button" className={`ds-day${isSel ? ' selected' : ''}${isToday ? ' today' : ''}`} onClick={() => onPick(d)} key={toDateKey(d)}>
      <span className="ds-dow">{labels[(d.getDay() + 6) % 7]}</span><span className="ds-num">{d.getDate()}</span>{has && <span className="ds-dot" />}
    </button>
  })}</div>
}
function DayGrid({ anchor, rows, outside, hourFrom, hourTo, evt, onPick, groups, language }: {
  anchor: Date
  rows: CrmRecord[]
  outside: CrmRecord[]
  hourFrom: number
  hourTo: number
  evt: (row: CrmRecord) => ReactNode
  onPick: (day: Date) => void
  groups: Record<string, CrmRecord[]>
  language: Language
}) {
  const wrapRef = useRef<HTMLDivElement | null>(null)
  useEffect(() => {
    const now = new Date()
    if (!sameDay(now, anchor) || now.getHours() < hourFrom || now.getHours() > hourTo) return
    const target = wrapRef.current?.querySelector<HTMLElement>('.hour-row.now')
    const id = setTimeout(() => target?.scrollIntoView({ block: 'center' }), 0)
    return () => clearTimeout(id)
  }, [anchor, hourFrom, hourTo])
  return <>
    <DateStrip anchor={anchor} groups={groups} language={language} onPick={onPick} />
    <div className="grid-wrap" ref={wrapRef}>
      {Array.from({ length: hourTo - hourFrom + 1 }, (_, i) => hourFrom + i).map((hour) => {
        const at = rows.filter((row) => new Date(String(row.properties.scheduledstart)).getHours() === hour)
        const showNow = sameDay(new Date(), anchor) && new Date().getHours() === hour
        return <div className={`hour-row${showNow ? ' now' : ''}`} key={hour}>
          <div className="hour-label">{pad(hour)}:00</div>
          <div className="hour-cell">{at.map(evt)}</div>
          {showNow && <div className="now-line" style={{ top: `${Math.round(new Date().getMinutes() / 60 * 100)}%` }} />}
        </div>
      })}
      {outside.length > 0 && <div className="hour-row"><div className="hour-label">Other</div><div className="hour-cell">{outside.map(evt)}</div></div>}
    </div>
  </>
}
function CalendarPage() {
  const { view: rawView, date } = useParams()
  const navigate = useNavigate()
  const adapter = useData()
  const { language, t } = useI18n()
  const view: CalendarView = calendarViews.includes(rawView as CalendarView) ? rawView as CalendarView : 'agenda'
  const anchor = useMemo(() => parseDateKey(date), [date])
  const [rows, setRows] = useState<CrmRecord[]>([])
  const [status, setStatus] = useState<'loading' | 'ready' | 'error'>('loading')
  const touch = useRef<{ x: number; y: number; time: number } | null>(null)
  const go = useCallback((nextView: CalendarView, nextDate: Date, replace = false) => navigate(`/calendar/${nextView}/${toDateKey(nextDate)}`, { replace }), [navigate])
  useEffect(() => {
    const range = calendarRange(view, anchor)
    setStatus('loading')
    void adapter.query('appointment', { conditions: [{ field: 'scheduledstart', op: 'ge', value: range.from }, { field: 'scheduledstart', op: 'lt', value: range.to }], orderBy: 'scheduledstart', pageSize: 500 }).then((items) => { setRows(items); setStatus('ready') }).catch(() => setStatus('error'))
  }, [adapter, anchor, view])
  const groups = groupAppointments(rows)
  const labels = dowLabels(language)
  const timeStr = (value: CrmValue) => new Date(String(value)).toLocaleTimeString(language, { hour: '2-digit', minute: '2-digit' })
  const subjectOf = (row: CrmRecord) => String(row.properties.subject ?? '(no subject)')
  const title = view === 'agenda'
    ? 'Next 30 days'
    : view === 'week'
      ? `${startOfWeek(anchor).toLocaleDateString(language, { day: 'numeric', month: 'short' })} \u2013 ${addDays(startOfWeek(anchor), 6).toLocaleDateString(language, { day: 'numeric', month: 'short' })}`
      : anchor.toLocaleDateString(language, { month: 'long', year: 'numeric' })
  const evt = (row: CrmRecord) => <Link className="evt" to={`/form/appointment/${row.id}`} key={row.id}><div className="evt-time">{timeStr(row.properties.scheduledstart)}</div><div className="evt-title">{subjectOf(row)}</div></Link>

  const HOUR_FROM = 6
  const HOUR_TO = 21
  const outside = rows.filter((row) => { const h = new Date(String(row.properties.scheduledstart)).getHours(); return h < HOUR_FROM || h > HOUR_TO })
  const weekDays = Array.from({ length: 7 }, (_, i) => addDays(startOfWeek(anchor), i))
  const monthStart = startOfWeek(new Date(anchor.getFullYear(), anchor.getMonth(), 1))
  const monthDays = Array.from({ length: 42 }, (_, i) => addDays(monthStart, i))
  const agendaKeys = Object.keys(groups).sort()

  return <>
    <div className="cal-tabs">{calendarViews.map((item) => <button type="button" className={`cal-tab${view === item ? ' active' : ''}`} onClick={() => go(item, anchor, true)} key={item}>{t(item)}</button>)}</div>
    <div className="cal-toolbar">
      <div className="cal-title">{title}</div>
      <button type="button" className="cal-today-btn" onClick={() => go(view, new Date())}>Today</button>
      <button type="button" className="cal-nav" aria-label="Previous" onClick={() => go(view, shiftCalendar(view, anchor, -1))}>{'\u2039'}</button>
      <button type="button" className="cal-nav" aria-label="Next" onClick={() => go(view, shiftCalendar(view, anchor, 1))}>{'\u203A'}</button>
    </div>
    <div className="cal-content-holder">
      <div className="cal-swipe"
        onTouchStart={(event) => { const point = event.touches[0]; touch.current = { x: point.clientX, y: point.clientY, time: Date.now() } }}
        onTouchEnd={(event) => { if (!touch.current) return; const point = event.changedTouches[0]; const dx = point.clientX - touch.current.x; const dy = point.clientY - touch.current.y; if (Date.now() - touch.current.time < 600 && Math.abs(dx) > 70 && Math.abs(dx) > Math.abs(dy) * 1.6) go(view, shiftCalendar(view, anchor, dx < 0 ? 1 : -1)); touch.current = null }}>
        {status === 'loading' && rows.length === 0 && <div className="loading">Loading visits…</div>}
        {status === 'error' && <div className="empty">Failed to load visits.</div>}

        {view === 'agenda' && (agendaKeys.length
          ? agendaKeys.map((groupKey) => {
            const day = parseDateKey(groupKey)
            const isToday = sameDay(day, new Date())
            return <div className={`agenda-day${isToday ? ' today' : ''}`} key={groupKey}>
              <div className="agenda-datebox" onClick={() => go('day', day, true)}><span className="ad-dow">{day.toLocaleDateString(language, { weekday: 'short' })}</span><span className="ad-num">{day.getDate()}</span></div>
              <div className="agenda-events">
                <div className="agenda-day-lbl">{isToday && <b>Today</b>}{isToday ? ' \u00B7 ' : ''}{day.toLocaleDateString(language, { weekday: 'long', month: 'long', day: 'numeric' })}</div>
                {groups[groupKey].map((row) => {
                  const dur = durationLabel(row.properties.scheduledstart, row.properties.scheduledend)
                  return <Link className="agenda-item" to={`/form/appointment/${row.id}`} key={row.id}>
                    <div className="agenda-time">{timeStr(row.properties.scheduledstart)}{dur && <small>{dur}</small>}</div>
                    <div className="agenda-body"><div className="agenda-title">{subjectOf(row)}</div><div className="agenda-loc">{String(row.properties.location ?? lookupName(row.properties.regardingobjectid))}</div></div>
                  </Link>
                })}
              </div>
            </div>
          })
          : status === 'ready' && <div className="empty">No visits in the next 30 days.<br /><small>Tap + to schedule one.</small></div>)}

        {view === 'day' && <DayGrid anchor={anchor} rows={rows} outside={outside} hourFrom={HOUR_FROM} hourTo={HOUR_TO} evt={evt} onPick={(day) => go('day', day, true)} groups={groups} language={language} />}

        {view === 'week' && <div className="grid-wrap grid-scroll"><div className="day-cols">{weekDays.map((day, i) => {
          const dayEvents = groups[toDateKey(day)] ?? []
          const isToday = sameDay(day, new Date())
          return <div className="day-col" key={toDateKey(day)}>
            <div className={`day-col-hdr${isToday ? ' today' : ''}`} onClick={() => go('day', day, true)}>{labels[i]} {day.getDate()}{dayEvents.length ? ` \u00B7 ${dayEvents.length}` : ''}</div>
            {dayEvents.length ? dayEvents.map(evt) : <div style={{ padding: '10px 6px', color: 'var(--text-3)', fontSize: '11px', textAlign: 'center' }}>{'\u2014'}</div>}
          </div>
        })}</div></div>}

        {view === 'month' && <div className="month-grid">
          {labels.map((labelText) => <div className="month-dow" key={labelText}>{labelText}</div>)}
          {monthDays.map((day) => {
            const dayEvents = groups[toDateKey(day)] ?? []
            const inMonth = day.getMonth() === anchor.getMonth()
            const isToday = sameDay(day, new Date())
            return <div className={`month-cell${inMonth ? '' : ' other'}${isToday ? ' today' : ''}`} onClick={() => go('day', day, true)} key={toDateKey(day)}>
              <span className="month-daynum">{day.getDate()}</span>
              <div className="month-dots">{dayEvents.slice(0, 4).map((_, i) => <span className="month-dot" key={i} />)}{dayEvents.length > 4 && <span className="month-more">+{dayEvents.length - 4}</span>}</div>
            </div>
          })}
        </div>}
      </div>
    </div>
  </>
}

/* ------------------------------------------------------------------ *
 * Settings & upsell
 * ------------------------------------------------------------------ */
function SettingsPage() {
  const adapter = useData()
  const { settings, updateSettings } = useSettings()
  const [draft, setDraft] = useState(settings)
  const [saved, setSaved] = useState(false)
  useEffect(() => setDraft(settings), [settings])
  const save = async (event: FormEvent) => { event.preventDefault(); await updateSettings(draft); setSaved(true); setTimeout(() => setSaved(false), 1800) }
  return <form onSubmit={(event) => void save(event)}>
    <div className="form-section"><div className="card">
      <h2>AI API Key</h2>
      <div className="form-field">
        <input type="password" className="set-input" autoComplete="off" aria-label="AI API Key" placeholder="sk-… or sk-or-v1-…" value={draft.apiKey} onChange={(event) => setDraft({ ...draft, apiKey: event.target.value })} />
        <div className="set-hint">OpenAI (sk-…) or OpenRouter (sk-or-v1-…) key. Required for AI summaries.</div>
      </div>
    </div></div>
    <div className="form-section"><div className="card">
      <h2>Theme</h2>
      <div className="set-seg">
        <button type="button" className={`set-opt${draft.theme === 'light' ? ' active' : ''}`} onClick={() => setDraft({ ...draft, theme: 'light' })}>Light</button>
        <button type="button" className={`set-opt${draft.theme === 'dark' ? ' active' : ''}`} onClick={() => setDraft({ ...draft, theme: 'dark' })}>Dark</button>
      </div>
    </div></div>
    <div className="form-section"><div className="card">
      <h2>Language</h2>
      <div className="set-seg">{languages.map((lang) => <button type="button" key={lang} className={`set-opt${draft.lang === lang ? ' active' : ''}`} onClick={() => setDraft({ ...draft, lang })}>{LANG_LABELS[lang]}</button>)}</div>
    </div></div>
    <div className="form-section"><div className="card">
      <h2>App / Organization</h2>
      <div className="set-hint">If your account has access to multiple Resco apps or projects, open Setup to switch between them.</div>
      <button type="button" className="btn-secondary" style={{ marginTop: 10 }} onClick={() => void adapter.openSetup()}>Open Setup {'\u2192'}</button>
    </div></div>
    <button className="btn-primary">{saved ? 'Settings saved.' : 'Save'}</button>
  </form>
}

function UpsellPage() {
  const adapter = useData()
  const points = [
    { icon: 'clipboard', title: 'Inspections & Audits', text: 'Drag-and-drop smart forms with photos, signatures, barcodes and scoring — offline-first.' },
    { icon: 'check', title: 'Rules Engine', text: 'Advanced business logic and validations without writing code.' },
    { icon: 'chart', title: 'Reports & Dashboards', text: 'Turn collected field data into branded PDF reports instantly.' },
    { icon: 'spark', title: 'AI-powered workflows', text: 'AI features that speed up day-to-day work for field teams.' },
  ]
  return <>
    <div className="ups-hero">
      <div className="ups-kicker"><span className="ups-kicker-ico"><Icon name="spark" /></span>Resco Mobile Platform</div>
      <div className="ups-title">Need inspections & smart forms?</div>
      <div className="ups-text">Your Sales CRM runs on the Resco Mobile Platform. The same platform powers dynamic inspections, audits, questionnaires and field-service apps — fully offline, no code required.</div>
      <button type="button" className="ups-cta" onClick={() => void adapter.openUrl('https://www.resco.net/platform-overview/')}>Open resco.net {'\u2197'}</button>
    </div>
    <div className="ups-points">{points.map((point) => <div className="ups-point" key={point.title}>
      <span className="ups-point-ico"><Icon name={point.icon} /></span>
      <div><div className="ups-point-title">{point.title}</div><div className="ups-point-text">{point.text}</div></div>
    </div>)}</div>
  </>
}

/* ------------------------------------------------------------------ *
 * Root
 * ------------------------------------------------------------------ */
export function AppRoot({ adapter }: { adapter: DataAdapter }) {
  return <AppProviders adapter={adapter}><HashRouter><AppRoutes /></HashRouter></AppProviders>
}

export default function App() {
  return <AppRoot adapter={createDataAdapter()} />
}
