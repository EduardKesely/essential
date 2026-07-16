import type { CrmRecord, CrmValue } from './data'

export type MetricsPeriod = 'daily' | 'weekly' | 'monthly'
export type AppointmentMetricBucket = {
  start: Date
  end: Date
  completed: number
  open: number
  canceled: number
}
export type AppointmentMetrics = {
  buckets: AppointmentMetricBucket[]
  current: AppointmentMetricBucket
  previous: AppointmentMetricBucket
  percentChange: number | null
}

export const startOfPeriod = (value: Date, period: MetricsPeriod) => {
  const date = new Date(value)
  date.setHours(0, 0, 0, 0)
  if (period === 'weekly') {
    const mondayOffset = (date.getDay() + 6) % 7
    date.setDate(date.getDate() - mondayOffset)
  } else if (period === 'monthly') {
    date.setDate(1)
  }
  return date
}

export const shiftPeriod = (value: Date, period: MetricsPeriod, amount: number) => {
  const date = new Date(value)
  if (period === 'daily') date.setDate(date.getDate() + amount)
  else if (period === 'weekly') date.setDate(date.getDate() + amount * 7)
  else date.setMonth(date.getMonth() + amount)
  return date
}

const activityDate = (row: CrmRecord): Date | null => {
  const state = Number(row.properties.statecode)
  const value: CrmValue = state === 1 || state === 2
    ? row.properties.actualend ?? row.properties.scheduledend
    : row.properties.scheduledend ?? row.properties.scheduledstart
  if (!value) return null
  const date = value instanceof Date ? value : new Date(String(value))
  return Number.isNaN(date.getTime()) ? null : date
}

export function buildAppointmentMetrics(rows: CrmRecord[], period: MetricsPeriod, now = new Date()): AppointmentMetrics {
  const currentStart = startOfPeriod(now, period)
  const buckets = Array.from({ length: 7 }, (_, index) => {
    const start = shiftPeriod(currentStart, period, index - 6)
    return {
      start,
      end: shiftPeriod(start, period, 1),
      completed: 0,
      open: 0,
      canceled: 0,
    }
  })

  for (const row of rows) {
    const date = activityDate(row)
    if (!date) continue
    const bucket = buckets.find((item) => date >= item.start && date < item.end)
    if (!bucket) continue
    const state = Number(row.properties.statecode)
    if (state === 1) bucket.completed++
    else if (state === 2) bucket.canceled++
    else if (state === 0 || state === 3) bucket.open++
  }

  const current = buckets[6]
  const previous = buckets[5]
  const percentChange = previous.completed === 0
    ? null
    : Math.round(((current.completed - previous.completed) / previous.completed) * 100)
  return { buckets, current, previous, percentChange }
}

export function metricBucketLabel(bucket: AppointmentMetricBucket, period: MetricsPeriod, language: string) {
  if (period === 'daily') return bucket.start.toLocaleDateString(language, { month: 'short', day: 'numeric' })
  if (period === 'weekly') return bucket.start.toLocaleDateString(language, { day: 'numeric', month: 'short' })
  return bucket.start.toLocaleDateString(language, { month: 'short' })
}

/** Build a smooth cubic SVG path through equal-spaced points (0..1 normalized y). */
export function smoothLinePath(values: number[], width: number, height: number, padY = 8) {
  const max = Math.max(1, ...values)
  const n = values.length
  if (n === 0) return { line: '', area: '', points: [] as { x: number; y: number; value: number }[] }
  const points = values.map((value, index) => ({
    x: n === 1 ? width / 2 : (index / (n - 1)) * width,
    y: padY + (1 - value / max) * (height - padY * 2),
    value,
  }))
  if (n === 1) {
    const p = points[0]
    return {
      line: `M ${p.x} ${p.y}`,
      area: `M ${p.x} ${height} L ${p.x} ${p.y} L ${p.x} ${height} Z`,
      points,
    }
  }
  let line = `M ${points[0].x} ${points[0].y}`
  for (let i = 0; i < n - 1; i++) {
    const p0 = points[i === 0 ? 0 : i - 1]
    const p1 = points[i]
    const p2 = points[i + 1]
    const p3 = points[i + 2] ?? p2
    const cp1x = p1.x + (p2.x - p0.x) / 6
    const cp1y = p1.y + (p2.y - p0.y) / 6
    const cp2x = p2.x - (p3.x - p1.x) / 6
    const cp2y = p2.y - (p3.y - p1.y) / 6
    line += ` C ${cp1x} ${cp1y}, ${cp2x} ${cp2y}, ${p2.x} ${p2.y}`
  }
  const first = points[0]
  const last = points[n - 1]
  const area = `${line} L ${last.x} ${height} L ${first.x} ${height} Z`
  return { line, area, points }
}
