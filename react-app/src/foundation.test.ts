import { createElement } from 'react'
import { cleanup, render, screen } from '@testing-library/react'
import { afterEach, describe, expect, it, vi } from 'vitest'
import App from './App'
import { buildAccountPrompt, detectProvider, markdownBlocks, providerConfig, requestSummary, type AccountSnapshot } from './ai'
import { calendarRange, parseDateKey, shiftCalendar, startOfWeek, toDateKey } from './calendar'
import { entities } from './config'
import { defaultColumns, MobileCrmAdapter, MockDataAdapter, normalizeBridgeValue, normalizeId, sampleData, toLookup } from './data'
import { formatDate, formatMoney } from './format'
import { resolveFilterConditions, validateForm } from './form'
import { defaultSettings, loadLocalSettings, sanitizeSettings } from './settings'

afterEach(() => {
  cleanup()
  vi.useRealTimers()
  vi.unstubAllGlobals()
})

describe('formatting', () => {
  it('formats valid values and safely handles invalid dates', () => {
    expect(formatDate('2026-07-14T12:00:00Z', 'en')).toContain('2026')
    expect(formatDate('not-a-date')).toBe('')
    expect(formatMoney(1250, 'en')).toContain('1,250')
  })
})

describe('settings sanitization', () => {
  it('retains supported values and resets invalid values', () => {
    expect(sanitizeSettings({ apiKey: 'sk-test', theme: 'dark', lang: 'ja' })).toEqual({
      apiKey: 'sk-test',
      theme: 'dark',
      lang: 'ja',
    })
    expect(sanitizeSettings({ apiKey: 42, theme: 'blue', lang: 'xx' })).toEqual({
      apiKey: '',
      theme: 'light',
      lang: 'en',
    })
  })
})

describe('mock bridge querying', () => {
  it('supports search, conditions, sorting and paging', async () => {
    const adapter = new MockDataAdapter()
    const searched = await adapter.query('account', {
      search: 'northwind',
      searchFields: ['name'],
    })
    expect(searched).toHaveLength(1)
    expect(searched[0].properties.name).toBe('Northwind Field Services')

    const preferred = await adapter.query('account', {
      conditions: [{ field: 'accountcategorycode', op: 'eq', value: 1 }],
      orderBy: 'name',
      pageSize: 1,
    })
    expect(preferred).toHaveLength(1)
    expect(preferred[0].id).toBe('acc-1')
  })

  it('supports CRUD and lookup conditions', async () => {
    const adapter = new MockDataAdapter()
    const created = await adapter.save('contact', undefined, {
      lastname: 'Tester',
      fullname: 'Ada Tester',
      parentcustomerid: { id: 'acc-1', entityName: 'account', primaryName: 'Northwind' },
    })
    expect((await adapter.load('contact', created.id)).properties.lastname).toBe('Tester')
    expect(await adapter.query('contact', { conditions: [{ field: 'parentcustomerid', op: 'eq', value: 'acc-1' }] })).toHaveLength(2)
    await adapter.save('contact', created.id, { jobtitle: 'VP' })
    expect((await adapter.load('contact', created.id)).properties.jobtitle).toBe('VP')
    await adapter.delete('contact', created.id)
    await expect(adapter.load('contact', created.id)).rejects.toThrow('Record not found')
  })
})

describe('bridge conversions and list filters', () => {
  it('normalizes ids and references from JSBridge shapes', () => {
    expect(normalizeId('{ABC-123}')).toBe('abc-123')
    expect(toLookup({ Id: '{ABC}', EntityName: 'account', PrimaryName: 'A' })).toEqual({
      id: 'abc', entityName: 'account', primaryName: 'A',
    })
  })

  it('normalizes bridge money wrappers without damaging references', () => {
    expect(normalizeBridgeValue({ value: 125000 })).toBe(125000)
    expect(normalizeBridgeValue({ Value: '68000.50' })).toBe(68000.5)
    expect(normalizeBridgeValue({ id: '{ACC-1}', entityName: 'account', primaryName: 'Northwind', value: 9 })).toEqual({
      id: 'acc-1', entityName: 'account', primaryName: 'Northwind',
    })
  })

  it('resolves complete default projections for calendar and AI gathering', () => {
    expect(defaultColumns('appointment')).toEqual(expect.arrayContaining([
      'activityid', 'subject', 'description', 'scheduledstart', 'scheduledend',
      'location', 'regardingobjectid', 'statecode',
    ]))
    expect(defaultColumns('contact')).toEqual(expect.arrayContaining([
      'contactid', 'fullname', 'jobtitle', 'emailaddress1', 'telephone1',
      'mobilephone', 'parentcustomerid', 'statecode', 'modifiedon',
    ]))
    expect(defaultColumns('account')).toEqual(expect.arrayContaining([
      'accountid', 'name', 'accountnumber', 'creditlimit', 'address1_stateorprovince',
      'ownerid', 'createdon', 'modifiedon', 'statecode',
    ]))
    expect(defaultColumns('task')).toEqual(expect.arrayContaining(['subject', 'description', 'modifiedon']))
  })

  it('uses sync-finished registration and synchronizeOnForeground(false)', async () => {
    let onFinished: (() => void) | undefined
    const synchronizeOnForeground = vi.fn()
    vi.stubGlobal('MobileCRM', {
      Application: {
        onSyncFinished: vi.fn((callback: () => void) => { onFinished = callback }),
        synchronizeOnForeground,
        synchronize: vi.fn(),
      },
    })
    const promise = new MobileCrmAdapter().synchronize()
    expect(synchronizeOnForeground).toHaveBeenCalledWith(false)
    onFinished?.()
    await expect(promise).resolves.toBeUndefined()
  })

  it('resolves static and date-aware configured filters', () => {
    expect(resolveFilterConditions(entities.account.list.filters, 'stage1')[0]).toMatchObject({ field: 'accountcategorycode', value: 1 })
    expect(resolveFilterConditions(entities.appointment.list.filters, 'today')).toHaveLength(2)
  })
})

describe('form validation', () => {
  it('reports only missing required typed fields', () => {
    const fields = entities.appointment.form.sections.flatMap((section) => section.fields)
    expect(validateForm(fields, { subject: 'Visit' })).toEqual(['Start Time', 'End Time'])
    expect(validateForm(fields, { subject: 'Visit', scheduledstart: new Date(), scheduledend: new Date() })).toEqual([])
  })
})

describe('calendar range helpers', () => {
  const anchor = parseDateKey('2026-07-14')
  it('uses Monday weeks and inclusive/exclusive ranges', () => {
    expect(toDateKey(startOfWeek(anchor))).toBe('2026-07-13')
    expect(toDateKey(calendarRange('week', anchor).to)).toBe('2026-07-20')
    expect(toDateKey(calendarRange('month', anchor).to)).toBe('2026-08-10')
  })
  it('shifts each calendar view by its period', () => {
    expect(toDateKey(shiftCalendar('day', anchor, 1))).toBe('2026-07-15')
    expect(toDateKey(shiftCalendar('week', anchor, -1))).toBe('2026-07-07')
    expect(toDateKey(shiftCalendar('month', anchor, 1))).toBe('2026-08-01')
  })
})

describe('AI provider and prompt logic', () => {
  const snapshot: AccountSnapshot = {
    account: sampleData.account[0],
    contacts: sampleData.contact.slice(0, 1),
    tasks: sampleData.task,
    phonecalls: sampleData.phonecall,
    emails: sampleData.email,
    appointments: sampleData.appointment.slice(0, 1),
  }
  it('detects endpoints and builds grounded two-mode prompts', () => {
    expect(detectProvider('sk-or-v1-test')).toBe('openrouter')
    expect(providerConfig('sk-test').url).toContain('openai.com')
    expect(buildAccountPrompt(snapshot, 'previsit', 'de').system).toContain('Answer in German')
    expect(buildAccountPrompt(snapshot, 'executive', 'en').user).toContain('Northwind Field Services')
  })
  it('encodes approved output constraints and rich grounded fields', () => {
    const previsit = buildAccountPrompt(snapshot, 'previsit', 'en')
    expect(previsit.system).toContain('150–220 words')
    expect(previsit.system).toContain('exactly 3 numbered')
    expect(previsit.system).toContain('Never invent, infer, or embellish')
    expect(previsit.system).toContain('## Account Snapshot')
    expect(previsit.system).toContain('## Key Contacts')
    expect(previsit.system).toContain('## Recent Activity')
    expect(previsit.system).toContain('## Open Items')
    expect(previsit.system).toContain('## Talking Points')
    expect(previsit.user).toContain('jobtitle=')
    expect(previsit.user).toContain('description=')
    expect(previsit.user).toContain('scheduledstart=')

    const executive = buildAccountPrompt(snapshot, 'executive', 'en')
    expect(executive.system).toContain('maximum 100 words')
    expect(executive.system).toContain('Highlights: 2–3 bullets')
    expect(executive.system).toContain('exactly 2 numbered actions')
    expect(executive.system).toContain('## Snapshot')
    expect(executive.system).toContain('## Highlights')
    expect(executive.system).toContain('## Next Steps')
  })
  it('parses native adapter responses and markdown safely', async () => {
    const summary = await requestSummary(new MockDataAdapter(), 'sk-test', snapshot, 'executive', 'en')
    expect(summary).toContain('Mock summary')
    expect(markdownBlocks('## Snapshot\n- Fact')).toEqual([
      { type: 'heading', text: 'Snapshot' }, { type: 'bullet', text: 'Fact' },
    ])
  })
})

describe('settings persistence', () => {
  it('falls back when local storage JSON is corrupt', () => {
    expect(loadLocalSettings({ getItem: () => '{bad' })).toEqual(defaultSettings)
  })
})

describe('route rendering', () => {
  it('renders home and configured list routes', async () => {
    window.location.hash = '#/home'
    const view = render(createElement(App))
    expect(await screen.findByText(/Good (morning|afternoon|evening)/)).toBeInTheDocument()
    cleanup()
    window.location.hash = '#/list/account'
    render(createElement(App))
    expect(await screen.findByRole('heading', { name: 'Accounts' })).toBeInTheDocument()
    view.unmount()
  })
})
