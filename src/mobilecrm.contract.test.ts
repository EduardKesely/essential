import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { MobileCrmAdapter } from './data'

type ConditionCall = [field: string, operator: string, value?: unknown]

function installMobileCrmStub() {
  const state = {
    entity: null as EntityStub | null,
    fetch: null as FetchStub | null,
    deleted: null as [string, string] | null,
    saved: [] as DynamicEntityStub[],
    request: null as HttpRequestStub | null,
    requestedUrl: '',
    httpError: '',
    files: new Map<string, string>(),
    openedUrl: '',
    syncCallback: null as (() => void) | null,
    synchronize: vi.fn(),
    synchronizeOnForeground: vi.fn(),
    hideUIReplacement: vi.fn(),
    openHomeItemAsync: vi.fn(),
  }

  class FilterStub {
    type: 'and' | 'or' = 'and'
    filters: FilterStub[] = []
    conditions: ConditionCall[] = []
    where(field: string, operator: string, value?: unknown) {
      this.conditions.push([field, operator, value])
    }
  }

  class EntityStub {
    attributes: string[] = []
    filter?: FilterStub
    orders: [string, boolean][] = []
    readonly name: string
    constructor(name: string) {
      this.name = name
      state.entity = this
    }
    addAttribute(name: string) {
      this.attributes.push(name)
    }
    orderBy(field: string, descending: boolean) {
      this.orders.push([field, descending])
    }
  }

  class FetchStub {
    page = 0
    count = 0
    readonly entity: EntityStub
    constructor(entity: EntityStub) {
      this.entity = entity
      state.fetch = this
    }
    execute(_output: string, success: (rows: MobileCRMDynamicEntity[]) => void) {
      success([{
        entityName: this.entity.name,
        id: '{ACC-1}',
        properties: {
          accountid: '{ACC-1}',
          name: 'Northwind',
          ownerid: { Id: '{USER-1}', EntityName: 'systemuser', PrimaryName: 'Ada' },
        },
        save() {},
      }])
    }
  }

  class ReferenceStub {
    readonly entityName: string
    readonly id: string
    readonly primaryName: string
    constructor(entityName: string, id: string, primaryName = '') {
      this.entityName = entityName
      this.id = id
      this.primaryName = primaryName
    }
  }

  class DynamicEntityStub {
    properties: Record<string, unknown> = {}
    readonly entityName: string
    readonly id: string
    constructor(entityName: string, id = '') {
      this.entityName = entityName
      this.id = id
    }
    static createNew(entityName: string) {
      return new DynamicEntityStub(entityName, '{NEW-1}')
    }
    static loadById(
      entityName: string,
      id: string,
      success: (row: DynamicEntityStub) => void,
    ) {
      const row = new DynamicEntityStub(entityName, id)
      row.properties = { accountid: id, name: 'Loaded account' }
      success(row)
    }
    static deleteById(
      entityName: string,
      id: string,
      success: () => void,
    ) {
      state.deleted = [entityName, id]
      success()
    }
    save(callback: (this: DynamicEntityStub, error?: string) => void) {
      state.saved.push(this)
      callback.call(this)
    }
  }

  class HttpRequestStub {
    method = ''
    contentType = ''
    headers: Record<string, string> = {}
    body = ''
    encoding = ''
    constructor() {
      state.request = this
    }
    setBody(body: string, encoding: string) {
      this.body = body
      this.encoding = encoding
    }
    sendAsync(url: string) {
      state.requestedUrl = url
      return state.httpError
        ? Promise.reject(new Error(state.httpError))
        : Promise.resolve({ responseCode: 201, responseText: '{"ok":true}' })
    }
  }

  vi.stubGlobal('MobileCRM', {
    bridge: { alert: vi.fn() },
    FetchXml: { Filter: FilterStub, Entity: EntityStub, Fetch: FetchStub },
    Reference: ReferenceStub,
    DynamicEntity: DynamicEntityStub,
    Services: { HttpWebRequest: HttpRequestStub },
    Application: {
      onSyncFinished: (callback: () => void) => { state.syncCallback = callback },
      synchronize: state.synchronize,
      synchronizeOnForeground: state.synchronizeOnForeground,
      readFile: (
        name: string,
        success: (value: string) => void,
        failure: (message: string) => void,
      ) => state.files.has(name) ? success(state.files.get(name)!) : failure('missing'),
      writeFile: (
        name: string,
        content: string,
        append: boolean,
        success: () => void,
      ) => {
        state.files.set(name, append ? `${state.files.get(name) ?? ''}${content}` : content)
        success()
      },
      openUrl: (url: string) => { state.openedUrl = url },
    },
    UI: {
      HomeForm: {
        hideUIReplacement: state.hideUIReplacement,
        openHomeItemAsync: state.openHomeItemAsync,
      },
    },
  })

  return state
}

describe('MobileCRM adapter contract', () => {
  let state: ReturnType<typeof installMobileCrmStub>

  beforeEach(() => {
    state = installMobileCrmStub()
  })

  afterEach(() => {
    vi.useRealTimers()
    vi.unstubAllGlobals()
    vi.restoreAllMocks()
  })

  it('projects FetchXml columns and applies filters, search, paging, and ordering', async () => {
    const rows = await new MobileCrmAdapter().query('account', {
      columns: ['name'],
      conditions: [{ field: 'statecode', op: 'eq', value: 0 }],
      search: 'north',
      searchFields: ['name', 'address1_city'],
      orderBy: 'name',
      desc: true,
      page: 3,
      pageSize: 25,
    })

    expect(state.entity?.name).toBe('account')
    expect(state.entity?.attributes).toEqual(['name', 'accountid'])
    expect(state.entity?.filter?.conditions).toEqual([['statecode', 'eq', 0]])
    expect(state.entity?.filter?.filters[0]).toMatchObject({
      type: 'or',
      conditions: [
        ['name', 'like', '%north%'],
        ['address1_city', 'like', '%north%'],
      ],
    })
    expect(state.entity?.orders).toEqual([['name', true]])
    expect(state.fetch).toMatchObject({ page: 3, count: 25 })
    expect(rows[0]).toMatchObject({
      id: 'acc-1',
      properties: {
        ownerid: { id: 'user-1', entityName: 'systemuser', primaryName: 'Ada' },
      },
    })
  })

  it('loads, creates, updates, converts references, and deletes entities', async () => {
    const adapter = new MobileCrmAdapter()
    await expect(adapter.load('account', '{ACC-1}')).resolves.toMatchObject({
      id: 'acc-1',
      properties: { name: 'Loaded account' },
    })

    const created = await adapter.save('contact', undefined, {
      lastname: 'Tester',
      parentcustomerid: { id: '{ACC-1}', entityName: 'account', primaryName: 'Northwind' },
    })
    expect(created.id).toBe('new-1')
    expect(state.saved[0].properties.parentcustomerid).toMatchObject({
      entityName: 'account',
      id: 'acc-1',
      primaryName: 'Northwind',
    })

    await adapter.save('account', '{ACC-1}', { name: 'Updated' })
    expect(state.saved[1]).toMatchObject({ entityName: 'account', id: 'acc-1' })
    expect(state.saved[1].properties.name).toBe('Updated')

    await adapter.delete('account', '{ACC-1}')
    expect(state.deleted).toEqual(['account', 'acc-1'])
  })

  it('waits for sync completion and calls synchronizeOnForeground(true)', async () => {
    vi.useFakeTimers()
    const promise = new MobileCrmAdapter().synchronize()
    expect(state.synchronizeOnForeground).toHaveBeenCalledWith(true)
    expect(state.synchronize).not.toHaveBeenCalled()
    state.syncCallback?.()
    await expect(promise).resolves.toBeUndefined()
    expect(vi.getTimerCount()).toBe(0)
  })

  it('sends native HTTP body and headers and surfaces response errors', async () => {
    const adapter = new MobileCrmAdapter()
    await expect(adapter.request({
      url: 'https://api.example.test/summary',
      method: 'POST',
      headers: { Authorization: 'Bearer test', 'Content-Type': 'application/json' },
      body: '{"prompt":"hello"}',
    })).resolves.toEqual({ status: 201, text: '{"ok":true}' })

    expect(state.requestedUrl).toBe('https://api.example.test/summary')
    expect(state.request).toMatchObject({
      method: 'POST',
      contentType: 'application/json',
      headers: { Authorization: 'Bearer test', 'Content-Type': 'application/json' },
      body: '{"prompt":"hello"}',
      encoding: 'UTF-8',
    })

    state.httpError = 'offline'
    await expect(adapter.request({ url: 'https://api.example.test/fail' })).rejects.toThrow('offline')
  })

  it('uses Application file and URL APIs with recoverable missing files', async () => {
    const adapter = new MobileCrmAdapter()
    await adapter.writeSettingsFile('settings.json', '{"theme":"dark"}')
    await expect(adapter.readSettingsFile('settings.json')).resolves.toBe('{"theme":"dark"}')
    await expect(adapter.readSettingsFile('missing.json')).resolves.toBeNull()
    await adapter.openUrl('https://www.resco.net/')
    expect(state.openedUrl).toBe('https://www.resco.net/')
  })

  it('hides UI Replacement before opening the native Setup home item', async () => {
    const adapter = new MobileCrmAdapter()
    await adapter.openSetup()
    expect(state.hideUIReplacement).toHaveBeenCalledOnce()
    expect(state.openHomeItemAsync).toHaveBeenCalledWith('@Setup', expect.any(Function))
    expect(state.hideUIReplacement.mock.invocationCallOrder[0]).toBeLessThan(
      state.openHomeItemAsync.mock.invocationCallOrder[0],
    )
  })
})
