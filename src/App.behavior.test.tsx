import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { AppRoot } from './App'
import { MockDataAdapter, sampleData, type CrmRecord } from './data'
import { SETTINGS_STORAGE_KEY } from './settings'

function open(route: string, adapter = new MockDataAdapter()) {
  window.location.hash = route
  return { adapter, ...render(<AppRoot adapter={adapter} />) }
}

afterEach(() => {
  cleanup()
  localStorage.clear()
  window.location.hash = ''
  vi.useRealTimers()
  vi.unstubAllGlobals()
  vi.restoreAllMocks()
})

describe('dashboard behavior', () => {
  it('loads KPIs, exposes quick actions, and synchronizes through the adapter', async () => {
    const adapter = new MockDataAdapter()
    const synchronize = vi.spyOn(adapter, 'synchronize')
    open('#/home', adapter)

    expect(await screen.findByText('Northwind discovery workshop')).toBeInTheDocument()
    expect(screen.getByText('3')).toBeInTheDocument()
    expect(screen.getAllByRole('link', { name: /Accounts/ }).some((link) => link.getAttribute('href') === '#/list/account')).toBe(true)
    fireEvent.click(screen.getByRole('button', { name: 'Synchronize' }))
    await waitFor(() => expect(synchronize).toHaveBeenCalledOnce())
  })

  it('shows completed, open, and canceled appointment metrics and switches periods', async () => {
    const seed = structuredClone(sampleData)
    const now = new Date()
    const at = (dayOffset: number, hour: number) => {
      const value = new Date(now)
      value.setDate(value.getDate() + dayOffset)
      value.setHours(hour, 0, 0, 0)
      return value.toISOString()
    }
    seed.appointment = [
      { entityName: 'appointment', id: 'metric-done', properties: { activityid: 'metric-done', subject: 'Completed metric visit', statecode: 1, scheduledend: at(0, 10), actualend: at(0, 10) } },
      { entityName: 'appointment', id: 'metric-open', properties: { activityid: 'metric-open', subject: 'Open metric visit', statecode: 3, scheduledstart: at(0, 14), scheduledend: at(0, 15) } },
      { entityName: 'appointment', id: 'metric-canceled', properties: { activityid: 'metric-canceled', subject: 'Canceled metric visit', statecode: 2, scheduledend: at(0, 9), actualend: at(0, 9) } },
    ]
    open('#/dashboard', new MockDataAdapter(seed))

    expect(await screen.findByText('Completed visits')).toBeInTheDocument()
    const card = screen.getByLabelText('Completed visits trend').closest('.metrics-card')
    expect(card).toHaveTextContent('1')
    expect(card).toHaveTextContent('Open')
    expect(card).toHaveTextContent('Canceled')
    expect(card?.querySelector('.metrics-svg')).toBeTruthy()
    expect(card).toHaveTextContent(/Completed/)
    fireEvent.click(screen.getByRole('button', { name: 'Daily' }))
    expect(screen.getByRole('button', { name: 'Daily' })).toHaveClass('active')
  })
})

describe('list workspace behavior', () => {
  it('searches, filters, and bulk-deletes selected records', async () => {
    const adapter = new MockDataAdapter()
    const remove = vi.spyOn(adapter, 'delete')
    vi.stubGlobal('confirm', vi.fn(() => true))
    open('#/list/account', adapter)

    expect(await screen.findByText('Northwind Field Services')).toBeInTheDocument()
    const search = screen.getByPlaceholderText('Search accounts…')
    fireEvent.change(search, { target: { value: 'contoso' } })
    expect(await screen.findByText('Contoso Retail Group', {}, { timeout: 1500 })).toBeInTheDocument()
    await waitFor(() => expect(screen.queryByText('Northwind Field Services')).not.toBeInTheDocument())

    fireEvent.change(search, { target: { value: '' } })
    fireEvent.click(screen.getByRole('button', { name: 'Preferred Customer' }))
    expect(await screen.findByText('Northwind Field Services', {}, { timeout: 1500 })).toBeInTheDocument()
    await waitFor(() => expect(screen.queryByText('Contoso Retail Group')).not.toBeInTheDocument())

    fireEvent.click(screen.getByRole('button', { name: 'Select' }))
    fireEvent.click(screen.getByRole('button', { name: /Northwind Field Services/ }))
    fireEvent.click(screen.getByRole('button', { name: 'Delete' }))
    await waitFor(() => expect(remove).toHaveBeenCalledWith('account', 'acc-1'))
    expect(await screen.findByText('No records match this view.')).toBeInTheDocument()
  })
})

describe('generic form behavior', () => {
  it('blocks missing required fields and saves valid values', async () => {
    const adapter = new MockDataAdapter()
    const save = vi.spyOn(adapter, 'save')
    open('#/form/contact', adapter)

    fireEvent.click(screen.getByRole('button', { name: 'Save' }))
    expect(screen.getByRole('alert')).toHaveTextContent('Please fill in: Last Name')
    fireEvent.change(screen.getByLabelText(/Last Name/), { target: { value: 'Tester' } })
    fireEvent.click(screen.getByRole('button', { name: 'Save' }))

    await waitFor(() => expect(save).toHaveBeenCalledWith('contact', undefined, expect.objectContaining({ lastname: 'Tester' })))
    await waitFor(() => expect(window.location.hash).toMatch(/^#\/form\/contact\/contact-/))
    expect(await screen.findByRole('status')).toHaveTextContent('Contact saved')
  })

  it('selects a lookup using the accessible record picker', async () => {
    open('#/form/contact')
    fireEvent.click(screen.getByRole('button', { name: 'Company' }))
    expect(await screen.findByRole('dialog', { name: 'Select record' })).toBeInTheDocument()
    fireEvent.click(await screen.findByRole('button', { name: 'Northwind Field Services' }))
    // The picker closes and the selected record is shown as a chip beside the field.
    expect(await screen.findByText('Northwind Field Services')).toBeInTheDocument()
  })

  it('completes a scheduled appointment with the valid status reason and actual end', async () => {
    const adapter = new MockDataAdapter()
    const save = vi.spyOn(adapter, 'save')
    open('#/form/appointment/apt-1', adapter)

    const status = await screen.findByLabelText('Status')
    expect(status).toHaveValue('3')
    fireEvent.change(status, { target: { value: '1' } })
    fireEvent.click(screen.getByRole('button', { name: 'Save' }))

    await waitFor(() => expect(save).toHaveBeenCalledWith('appointment', 'apt-1', expect.objectContaining({
      statecode: 1,
      statuscode: 3,
      actualend: expect.any(Date),
    })))
  })

  it('blocks appointment save when end time is before start time', async () => {
    const adapter = new MockDataAdapter()
    const save = vi.spyOn(adapter, 'save')
    open('#/form/appointment', adapter)

    fireEvent.change(await screen.findByLabelText(/Subject/), { target: { value: 'Bad range visit' } })
    fireEvent.change(screen.getByLabelText(/Start Time/), { target: { value: '2030-01-02T15:00' } })
    fireEvent.change(screen.getByLabelText(/End Time/), { target: { value: '2030-01-02T14:00' } })
    fireEvent.click(screen.getByRole('button', { name: 'Save' }))

    expect(await screen.findByRole('alert')).toHaveTextContent('End time must be after the start time.')
    expect(save).not.toHaveBeenCalled()
  })
})

describe('account intelligence behavior', () => {
  it('switches between both modes and sends each mode configuration', async () => {
    localStorage.setItem(SETTINGS_STORAGE_KEY, JSON.stringify({ apiKey: 'sk-test', theme: 'light', lang: 'en' }))
    const adapter = new MockDataAdapter()
    const request = vi.spyOn(adapter, 'request')
    open('#/form/account/acc-1', adapter)

    expect(await screen.findByRole('heading', { name: 'Account intelligence' })).toBeInTheDocument()
    fireEvent.click(screen.getByRole('button', { name: 'Executive summary' }))
    fireEvent.click(screen.getByRole('button', { name: 'Generate AI summary' }))
    expect(await screen.findByRole('heading', { name: 'Mock summary' })).toBeInTheDocument()
    expect(JSON.parse(request.mock.calls[0][0].body ?? '{}')).toMatchObject({ max_tokens: 350 })

    fireEvent.click(screen.getByRole('button', { name: 'Pre-visit brief' }))
    fireEvent.click(screen.getByRole('button', { name: 'Regenerate summary' }))
    await waitFor(() => expect(request).toHaveBeenCalledTimes(2))
    expect(JSON.parse(request.mock.calls[1][0].body ?? '{}')).toMatchObject({ max_tokens: 700 })
  })
})

describe('calendar behavior', () => {
  it('renders agenda appointments and navigates day, week, month, and periods', async () => {
    const seed = structuredClone(sampleData)
    seed.appointment = [{
      entityName: 'appointment',
      id: 'calendar-1',
      properties: {
        activityid: 'calendar-1',
        subject: 'Contract review',
        scheduledstart: '2026-07-14T10:00:00',
        scheduledend: '2026-07-14T11:00:00',
        location: 'Berlin',
      },
    } satisfies CrmRecord]
    open('#/calendar/agenda/2026-07-14', new MockDataAdapter(seed))

    expect(await screen.findByText('Contract review')).toBeInTheDocument()
    fireEvent.click(screen.getByRole('button', { name: 'Day' }))
    await waitFor(() => expect(window.location.hash).toBe('#/calendar/day/2026-07-14'))
    expect(screen.getByText('10:00')).toBeInTheDocument()

    fireEvent.click(screen.getByRole('button', { name: 'Week' }))
    await waitFor(() => expect(window.location.hash).toBe('#/calendar/week/2026-07-14'))
    fireEvent.click(screen.getByRole('button', { name: 'Month' }))
    await waitFor(() => expect(window.location.hash).toBe('#/calendar/month/2026-07-14'))
    fireEvent.click(screen.getByRole('button', { name: 'Next' }))
    await waitFor(() => expect(window.location.hash).toBe('#/calendar/month/2026-08-01'))
    fireEvent.click(screen.getByRole('button', { name: 'Agenda' }))
    await waitFor(() => expect(window.location.hash).toBe('#/calendar/agenda/2026-08-01'))
  })
})
