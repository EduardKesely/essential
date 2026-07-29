import { describe, expect, it } from 'vitest'
import { buildAppointmentMetrics, metricBucketLabel, smoothLinePath } from './metrics'
import type { CrmRecord } from './data'

const appointment = (id: string, statecode: number, scheduledend: string, actualend?: string): CrmRecord => ({
  entityName: 'appointment',
  id,
  properties: { activityid: id, statecode, scheduledend, actualend },
})

describe('appointment metrics', () => {
  it('buckets standard appointment states and calculates period change', () => {
    const now = new Date('2026-07-15T12:00:00')
    const metrics = buildAppointmentMetrics([
      appointment('done-current-1', 1, '2026-07-15T10:00:00', '2026-07-15T10:10:00'),
      appointment('done-current-2', 1, '2026-07-15T11:00:00'),
      appointment('open-current', 3, '2026-07-15T15:00:00'),
      appointment('canceled-current', 2, '2026-07-15T09:00:00', '2026-07-15T08:30:00'),
      appointment('done-previous', 1, '2026-07-14T10:00:00', '2026-07-14T10:30:00'),
      appointment('outside', 1, '2026-06-01T10:00:00'),
    ], 'daily', now)

    expect(metrics.current).toMatchObject({ completed: 2, open: 1, canceled: 1 })
    expect(metrics.previous.completed).toBe(1)
    expect(metrics.percentChange).toBe(100)
    expect(metrics.buckets).toHaveLength(7)
  })

  it('starts weeks on Monday and handles a zero previous period', () => {
    const metrics = buildAppointmentMetrics([
      appointment('done', 1, '2026-07-15T10:00:00'),
    ], 'weekly', new Date('2026-07-15T12:00:00'))

    expect(metrics.current.start.getDay()).toBe(1)
    expect(metrics.current.completed).toBe(1)
    expect(metrics.percentChange).toBeNull()
    expect(metricBucketLabel(metrics.current, 'weekly', 'en')).toBeTruthy()
  })

  it('builds a smooth SVG line and area path for the chart', () => {
    const { line, area, points } = smoothLinePath([0, 2, 1, 4], 100, 50)
    expect(points).toHaveLength(4)
    expect(line.startsWith('M ')).toBe(true)
    expect(line).toContain(' C ')
    expect(area.endsWith('Z')).toBe(true)
    expect(points[3].value).toBe(4)
  })
})
