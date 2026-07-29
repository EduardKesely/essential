import { createContext, createElement, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from 'react'
import type { DataAdapter } from './data'

export const SETTINGS_STORAGE_KEY = 'crm_settings'
export const SETTINGS_BACKUP_FILE = 'crm_settings_backup.json'
export const languages = ['en', 'de', 'es', 'ja'] as const
export type Language = typeof languages[number]
export type Theme = 'light' | 'dark'
export type Settings = { apiKey: string; theme: Theme; lang: Language }
export const defaultSettings: Settings = { apiKey: '', theme: 'light', lang: 'en' }

export function sanitizeSettings(input: unknown): Settings {
  const value = input && typeof input === 'object' ? input as Partial<Settings> : {}
  return {
    apiKey: typeof value.apiKey === 'string' ? value.apiKey : defaultSettings.apiKey,
    theme: value.theme === 'dark' ? 'dark' : 'light',
    lang: languages.includes(value.lang as Language) ? value.lang as Language : 'en',
  }
}

export function loadLocalSettings(storage: Pick<Storage, 'getItem'> = localStorage): Settings {
  try {
    const raw = storage.getItem(SETTINGS_STORAGE_KEY)
    return raw ? sanitizeSettings(JSON.parse(raw)) : { ...defaultSettings }
  } catch {
    return { ...defaultSettings }
  }
}

type SettingsContextValue = {
  settings: Settings
  updateSettings: (patch: Partial<Settings>) => Promise<void>
}
const SettingsContext = createContext<SettingsContextValue | null>(null)

export function SettingsProvider({ adapter, children }: { adapter: DataAdapter; children: ReactNode }) {
  const [settings, setSettings] = useState(loadLocalSettings)

  useEffect(() => {
    if (settings.theme === 'dark') document.body.dataset.theme = 'dark'
    else delete document.body.dataset.theme
    document.documentElement.lang = settings.lang
  }, [settings.lang, settings.theme])

  useEffect(() => {
    if (localStorage.getItem(SETTINGS_STORAGE_KEY)) return
    void adapter.readSettingsFile(SETTINGS_BACKUP_FILE).then((raw) => {
      if (!raw) return
      try {
        const restored = sanitizeSettings(JSON.parse(raw))
        localStorage.setItem(SETTINGS_STORAGE_KEY, JSON.stringify(restored))
        setSettings(restored)
      } catch {
        // A corrupt best-effort backup must never block the app.
      }
    })
  }, [adapter])

  const updateSettings = useCallback(async (patch: Partial<Settings>) => {
    const next = sanitizeSettings({ ...settings, ...patch })
    setSettings(next)
    try { localStorage.setItem(SETTINGS_STORAGE_KEY, JSON.stringify(next)) } catch { /* storage may be unavailable */ }
    try { await adapter.writeSettingsFile(SETTINGS_BACKUP_FILE, JSON.stringify(next)) } catch { /* best effort */ }
  }, [adapter, settings])

  const value = useMemo(() => ({ settings, updateSettings }), [settings, updateSettings])
  return createElement(SettingsContext.Provider, { value }, children)
}

export function useSettings() {
  const context = useContext(SettingsContext)
  if (!context) throw new Error('useSettings must be used within SettingsProvider')
  return context
}
