import type { Language } from './settings'

const localeMap: Record<Language, string> = { en: 'en-US', de: 'de-DE', es: 'es-ES', ja: 'ja-JP' }

export const formatDate = (value: unknown, language: Language = 'en') => {
  if (!value) return ''
  const date = value instanceof Date ? value : new Date(String(value))
  return Number.isNaN(date.getTime()) ? '' : new Intl.DateTimeFormat(localeMap[language], { dateStyle: 'medium' }).format(date)
}

export const formatDateTime = (value: unknown, language: Language = 'en') => {
  if (!value) return ''
  const date = value instanceof Date ? value : new Date(String(value))
  return Number.isNaN(date.getTime()) ? '' : new Intl.DateTimeFormat(localeMap[language], { dateStyle: 'medium', timeStyle: 'short' }).format(date)
}

export const formatMoney = (value: unknown, language: Language = 'en', currency = 'EUR') => {
  const amount = typeof value === 'object' && value && 'value' in value ? Number(value.value) : Number(value)
  return new Intl.NumberFormat(localeMap[language], { style: 'currency', currency, maximumFractionDigits: 0 }).format(Number.isFinite(amount) ? amount : 0)
}
