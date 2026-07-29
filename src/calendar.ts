import type { CrmRecord } from './data'

export type CalendarView = 'agenda' | 'day' | 'week' | 'month'
export const calendarViews: CalendarView[] = ['agenda', 'day', 'week', 'month']

export const startOfDay = (date: Date) => new Date(date.getFullYear(), date.getMonth(), date.getDate())
export const addDays = (date: Date, days: number) => {
  const result = new Date(date)
  result.setDate(result.getDate() + days)
  return result
}
export const startOfWeek = (date: Date) => addDays(startOfDay(date), -((date.getDay() + 6) % 7))
export const toDateKey = (date: Date) => {
  const pad = (value: number) => String(value).padStart(2, '0')
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`
}
export const parseDateKey = (value?: string) => {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(value ?? '')
  return match ? new Date(Number(match[1]), Number(match[2]) - 1, Number(match[3])) : startOfDay(new Date())
}
export const calendarRange = (view: CalendarView, anchor: Date) => {
  if (view === 'day') {
    const from = startOfDay(anchor)
    return { from, to: addDays(from, 1) }
  }
  if (view === 'week') {
    const from = startOfWeek(anchor)
    return { from, to: addDays(from, 7) }
  }
  if (view === 'month') {
    const from = startOfWeek(new Date(anchor.getFullYear(), anchor.getMonth(), 1))
    return { from, to: addDays(from, 42) }
  }
  const from = startOfDay(anchor)
  return { from, to: addDays(from, 30) }
}
export const shiftCalendar = (view: CalendarView, anchor: Date, direction: number) => {
  if (view === 'day') return addDays(anchor, direction)
  if (view === 'week') return addDays(anchor, direction * 7)
  if (view === 'month') return new Date(anchor.getFullYear(), anchor.getMonth() + direction, 1)
  return addDays(anchor, direction * 30)
}
export const groupAppointments = (rows: CrmRecord[]) => rows.reduce<Record<string, CrmRecord[]>>((groups, row) => {
  const date = new Date(String(row.properties.scheduledstart ?? ''))
  if (!Number.isNaN(date.getTime())) (groups[toDateKey(date)] ??= []).push(row)
  return groups
}, {})
