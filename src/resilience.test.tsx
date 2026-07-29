import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react'
import { afterEach, describe, expect, it, vi } from 'vitest'
import App, { AppRoot } from './App'
import { createDataAdapter, MockDataAdapter, sampleData, type CrmRecord } from './data'
import { SETTINGS_BACKUP_FILE, SETTINGS_STORAGE_KEY } from './settings'

afterEach(() => {
  cleanup()
  localStorage.clear()
  window.location.hash = ''
  document.body.removeAttribute('data-theme')
  document.documentElement.lang = ''
  vi.unstubAllGlobals()
  vi.restoreAllMocks()
})

describe('offline startup and scale', () => {
  it('starts with MockDataAdapter without MobileCRM or network access', async () => {
    vi.stubGlobal('fetch', vi.fn(() => { throw new Error('network must not be used') }))
    expect(createDataAdapter()).toBeInstanceOf(MockDataAdapter)
    window.location.hash = '#/home'
    render(<App />)
    expect(await screen.findByText(/Good (morning|afternoon|evening)/)).toBeInTheDocument()
    expect(fetch).not.toHaveBeenCalled()
  })

  it('pages deterministically through a large synthetic dataset', async () => {
    const seed = structuredClone(sampleData)
    seed.account = Array.from({ length: 1_005 }, (_, index): CrmRecord => ({
      entityName: 'account',
      id: `account-${index}`,
      properties: {
        accountid: `account-${index}`,
        name: `Account ${String(index).padStart(4, '0')}`,
        accountcategorycode: index % 2 ? 1 : 2,
      },
    }))
    const adapter = new MockDataAdapter(seed)

    const page40 = await adapter.query('account', { orderBy: 'name', page: 40, pageSize: 25 })
    expect(page40).toHaveLength(25)
    expect(page40[0].properties.name).toBe('Account 0975')
    const finalPage = await adapter.query('account', { orderBy: 'name', page: 41, pageSize: 25 })
    expect(finalPage).toHaveLength(5)
    expect(finalPage[finalPage.length - 1]?.properties.name).toBe('Account 1004')
  })
})

describe('user-facing failures', () => {
  it('shows adapter query failures on dashboard and list views', async () => {
    const adapter = new MockDataAdapter()
    vi.spyOn(adapter, 'query').mockRejectedValue(new Error('offline cache unavailable'))
    window.location.hash = '#/home'
    const view = render(<AppRoot adapter={adapter} />)
    expect(await screen.findByRole('alert')).toHaveTextContent('Dashboard unavailable. offline cache unavailable')

    view.unmount()
    window.location.hash = '#/list/contact'
    render(<AppRoot adapter={adapter} />)
    expect(await screen.findByRole('alert')).toHaveTextContent('Could not load records. offline cache unavailable')
    expect(screen.getByRole('button', { name: 'Retry' })).toBeInTheDocument()
  })

  it('shows native request failures in account intelligence', async () => {
    localStorage.setItem(SETTINGS_STORAGE_KEY, JSON.stringify({ apiKey: 'sk-test', theme: 'light', lang: 'en' }))
    const adapter = new MockDataAdapter()
    vi.spyOn(adapter, 'request').mockRejectedValue(new Error('native HTTP unavailable'))
    window.location.hash = '#/form/account/acc-1'
    render(<AppRoot adapter={adapter} />)

    fireEvent.click(await screen.findByRole('button', { name: 'Generate AI summary' }))
    expect(await screen.findByText('native HTTP unavailable')).toBeInTheDocument()
  })
})

describe('settings recovery', () => {
  it('restores a valid file backup when localStorage is empty', async () => {
    const adapter = new MockDataAdapter()
    await adapter.writeSettingsFile(SETTINGS_BACKUP_FILE, JSON.stringify({
      apiKey: 'sk-restored',
      theme: 'dark',
      lang: 'de',
    }))
    window.location.hash = '#/settings'
    render(<AppRoot adapter={adapter} />)

    await waitFor(() => expect(document.body.dataset.theme).toBe('dark'))
    expect(document.documentElement.lang).toBe('de')
    expect(screen.getByLabelText(/AI API Key/)).toHaveValue('sk-restored')
    expect(JSON.parse(localStorage.getItem(SETTINGS_STORAGE_KEY) ?? '{}')).toMatchObject({
      theme: 'dark',
      lang: 'de',
    })
  })

  it('prefers valid localStorage and ignores corrupt file backups', async () => {
    localStorage.setItem(SETTINGS_STORAGE_KEY, JSON.stringify({ apiKey: 'sk-local', theme: 'light', lang: 'ja' }))
    const adapter = new MockDataAdapter()
    await adapter.writeSettingsFile(SETTINGS_BACKUP_FILE, '{broken')
    const readFile = vi.spyOn(adapter, 'readSettingsFile')
    window.location.hash = '#/settings'
    render(<AppRoot adapter={adapter} />)

    await waitFor(() => expect(document.documentElement.lang).toBe('ja'))
    expect(screen.getByLabelText(/AI API Key/)).toHaveValue('sk-local')
    expect(readFile).not.toHaveBeenCalled()
  })
})
