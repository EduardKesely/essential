import { entities, type Condition, type EntityName } from './config'

export type Lookup = { id: string; entityName: string; primaryName: string }
export type CrmValue = string | number | boolean | Date | Lookup | null | undefined
export type CrmProperties = Record<string, CrmValue>
export type CrmRecord = { entityName: string; id: string; properties: CrmProperties }
export type QueryOptions = {
  columns?: string[]
  conditions?: Condition[]
  search?: string
  searchFields?: string[]
  orderBy?: string
  desc?: boolean
  page?: number
  pageSize?: number
}
export type HttpRequest = {
  url: string
  method?: string
  headers?: Record<string, string>
  body?: string
}
export type HttpResponse = { status: number; text: string }

export interface DataAdapter {
  readonly kind: 'mobilecrm' | 'mock'
  query(entity: EntityName, options?: QueryOptions): Promise<CrmRecord[]>
  load(entity: EntityName, id: string): Promise<CrmRecord>
  save(entity: EntityName, id: string | undefined, properties: CrmProperties): Promise<CrmRecord>
  delete(entity: EntityName, id: string): Promise<void>
  synchronize(): Promise<void>
  request(request: HttpRequest): Promise<HttpResponse>
  openUrl(url: string): Promise<void>
  /** Opens the native Setup screen, where users with access to multiple grouped app projects can switch between them. */
  openSetup(): Promise<void>
  readSettingsFile(fileName: string): Promise<string | null>
  writeSettingsFile(fileName: string, content: string): Promise<void>
}

export const normalizeId = (id: unknown) => String(id ?? '').replace(/[{}]/g, '').toLowerCase()
const errorText = (error: unknown) => error instanceof Error ? error.message : String(error)
const supplementalColumns: Record<EntityName, readonly string[]> = {
  account: [
    'accountnumber', 'address1_stateorprovince', 'address1_composite', 'createdon',
    'modifiedon', 'statecode',
  ],
  contact: ['statecode', 'modifiedon'],
  task: ['modifiedon'],
  phonecall: ['modifiedon'],
  email: ['createdon', 'modifiedon'],
  appointment: ['modifiedon', 'statuscode', 'actualstart', 'actualend'],
  systemuser: ['internalemailaddress', 'isdisabled'],
}

/**
 * Complete, offline-safe projection used when a caller does not explicitly
 * request a narrower FetchXml projection.
 */
export const defaultColumns = (entityName: EntityName): string[] => {
  const config = entities[entityName]
  const formColumns = config.form.sections.flatMap((section) => section.fields.map((field) => field.name))
  return [...new Set([
    config.idField,
    config.primaryField,
    ...config.list.columns,
    ...config.list.searchFields,
    ...formColumns,
    ...supplementalColumns[entityName],
  ])]
}
export const isLookup = (value: unknown): value is Lookup => Boolean(
  value && typeof value === 'object' && 'id' in value && ('entityName' in value || 'EntityName' in value),
)
export const toLookup = (value: unknown): Lookup | null => {
  if (!value || typeof value !== 'object') return null
  const source = value as Record<string, unknown>
  const id = normalizeId(source.id ?? source.Id)
  if (!id) return null
  return {
    id,
    entityName: String(source.entityName ?? source.EntityName ?? ''),
    primaryName: String(source.primaryName ?? source.PrimaryName ?? ''),
  }
}
export const normalizeBridgeValue = (value: unknown): CrmValue => {
  const reference = toLookup(value)
  if (reference) return reference
  if (value && typeof value === 'object') {
    const wrapper = value as Record<string, unknown>
    const wrapped = wrapper.value ?? wrapper.Value
    if (wrapped !== undefined) {
      const numeric = Number(wrapped)
      return Number.isFinite(numeric) ? numeric : wrapped as CrmValue
    }
  }
  return value as CrmValue
}
const toBridgeValue = (value: CrmValue): unknown => {
  const ref = toLookup(value)
  return ref ? new MobileCRM.Reference(ref.entityName, ref.id, ref.primaryName) : value
}
const asRecord = (entity: EntityName, row: MobileCRMDynamicEntity): CrmRecord => ({
  entityName: entity,
  id: normalizeId(row.id || row.properties[entities[entity].idField]),
  properties: Object.fromEntries(Object.entries(row.properties).map(([key, value]) => [key, normalizeBridgeValue(value)])),
})

export class MobileCrmAdapter implements DataAdapter {
  readonly kind = 'mobilecrm'

  query(entityName: EntityName, options: QueryOptions = {}): Promise<CrmRecord[]> {
    return new Promise((resolve, reject) => {
      try {
        const entity = new MobileCRM.FetchXml.Entity(entityName)
        const columns = options.columns
          ? [...new Set([...options.columns, entities[entityName].idField])]
          : defaultColumns(entityName)
        columns.forEach((column) => entity.addAttribute(column))
        const filter = new MobileCRM.FetchXml.Filter()
        filter.type = 'and'
        let filtered = false
        for (const condition of options.conditions ?? []) {
          filter.where(condition.field, condition.op, condition.value)
          filtered = true
        }
        if (options.search && options.searchFields?.length) {
          const search = new MobileCRM.FetchXml.Filter()
          search.type = 'or'
          options.searchFields.forEach((field) => search.where(field, 'like', `%${options.search}%`))
          filter.filters = [search]
          filtered = true
        }
        if (filtered) entity.filter = filter
        if (options.orderBy) entity.orderBy(options.orderBy, Boolean(options.desc))
        const fetch = new MobileCRM.FetchXml.Fetch(entity)
        fetch.page = options.page ?? 1
        fetch.count = options.pageSize ?? 50
        fetch.execute(
          'DynamicEntities',
          (rows) => resolve((rows ?? []).map((row) => asRecord(entityName, row))),
          (error) => reject(new Error(error)),
          null,
        )
      } catch (error) {
        reject(new Error(errorText(error)))
      }
    })
  }

  load(entityName: EntityName, id: string): Promise<CrmRecord> {
    return new Promise((resolve, reject) => {
      const cleanId = normalizeId(id)
      const fallback = () => {
        void this.query(entityName, {
          columns: defaultColumns(entityName),
          conditions: [{ field: entities[entityName].idField, op: 'eq', value: cleanId }],
          pageSize: 1,
        }).then((rows) => rows[0] ? resolve(rows[0]) : reject(new Error(`Record not found: ${cleanId}`)), reject)
      }
      MobileCRM.DynamicEntity.loadById(
        entityName,
        cleanId,
        (row) => row?.properties ? resolve(asRecord(entityName, row)) : fallback(),
        fallback,
        null,
      )
    })
  }

  save(entityName: EntityName, id: string | undefined, properties: CrmProperties): Promise<CrmRecord> {
    return new Promise((resolve, reject) => {
      try {
        const row = id
          ? new MobileCRM.DynamicEntity(entityName, normalizeId(id))
          : MobileCRM.DynamicEntity.createNew(entityName)
        Object.entries(properties).forEach(([key, value]) => { row.properties[key] = toBridgeValue(value) })
        row.save(function (this: MobileCRMDynamicEntity, error) {
          const saved = this?.properties ? this : row
          if (error) reject(new Error(error))
          else resolve(asRecord(entityName, saved))
        })
      } catch (error) {
        reject(new Error(errorText(error)))
      }
    })
  }

  delete(entityName: EntityName, id: string): Promise<void> {
    return new Promise((resolve, reject) => {
      MobileCRM.DynamicEntity.deleteById(entityName, normalizeId(id), resolve, (error) => reject(new Error(error)), null)
    })
  }

  synchronize(): Promise<void> {
    return new Promise((resolve, reject) => {
      let settled = false
      // Safety only resets the UI spinner — never rejects. A long-running
      // native login/progress dialog is expected, not a failure.
      const safety = setTimeout(() => {
        if (!settled) { settled = true; resolve() }
      }, 60_000)
      const done = () => {
        if (!settled) {
          settled = true
          clearTimeout(safety)
          resolve()
        }
      }
      try {
        MobileCRM.Application.onSyncFinished(done)
        // forceLogin=true opens the full sync login dialog (URL, user,
        // organization, password) — same interactive setup screen the user
        // expects from the native Sync / www experience. forceLogin=false only
        // shows credentials when the password is not saved.
        if (typeof MobileCRM.Application.synchronizeOnForeground === 'function') {
          MobileCRM.Application.synchronizeOnForeground(true)
        } else {
          MobileCRM.Application.synchronize(false)
        }
      } catch (error) {
        settled = true
        clearTimeout(safety)
        reject(new Error(errorText(error)))
      }
    })
  }

  request(input: HttpRequest): Promise<HttpResponse> {
    return new Promise((resolve, reject) => {
      try {
        const request = new MobileCRM.Services.HttpWebRequest()
        request.method = input.method ?? 'GET'
        request.contentType = input.headers?.['Content-Type'] ?? 'application/json'
        request.headers = { ...(input.headers ?? {}) }
        if (input.body != null) request.setBody(input.body, 'UTF-8')
        const complete = (response: MobileCRM.Services.HttpWebResponse) => resolve({
          status: response.responseCode ?? response.status ?? 0,
          text: response.responseText ?? '',
        })
        if (typeof request.sendAsync === 'function') {
          request.sendAsync(input.url).then(complete, (error) => reject(new Error(errorText(error))))
        } else {
          request.send(input.url, complete, null)
        }
      } catch (error) {
        reject(new Error(errorText(error)))
      }
    })
  }

  openUrl(url: string): Promise<void> {
    MobileCRM.Application.openUrl(url)
    return Promise.resolve()
  }

  openSetup(): Promise<void> {
    return new Promise((resolve) => {
      try {
        // Our home screen is a UI Replacement iframe, so the classic native home
        // form (which hosts the Setup screen) is currently hidden. Reveal it first,
        // otherwise Setup has no native chrome to open into.
        if (typeof MobileCRM.UI.HomeForm.hideUIReplacement === 'function') {
          try {
            MobileCRM.UI.HomeForm.hideUIReplacement()
          } catch {
            /* ignore */
          }
        }
        MobileCRM.UI.HomeForm.openHomeItemAsync('@Setup', () => resolve())
        resolve()
      } catch {
        resolve()
      }
    })
  }

  readSettingsFile(fileName: string): Promise<string | null> {
    return new Promise((resolve) => MobileCRM.Application.readFile(fileName, resolve, () => resolve(null), null))
  }

  writeSettingsFile(fileName: string, content: string): Promise<void> {
    return new Promise((resolve, reject) => {
      MobileCRM.Application.writeFile(fileName, content, false, resolve, (error) => reject(new Error(error)), null)
    })
  }
}

const iso = (dayOffset: number, hour: number) => {
  const date = new Date()
  date.setDate(date.getDate() + dayOffset)
  date.setHours(hour, 0, 0, 0)
  return date.toISOString()
}
const lookup = (id: string, entityName: string, primaryName: string): Lookup => ({ id, entityName, primaryName })

export const sampleData: Record<EntityName, CrmRecord[]> = {
  account: [
    { entityName: 'account', id: 'acc-1', properties: { accountid: 'acc-1', name: 'Northwind Field Services', address1_city: 'Berlin', telephone1: '+49 30 555 0142', emailaddress1: 'hello@northwind.example', accountcategorycode: 1, creditlimit: 125000 } },
    { entityName: 'account', id: 'acc-2', properties: { accountid: 'acc-2', name: 'Contoso Retail Group', address1_city: 'Madrid', telephone1: '+34 91 555 0188', emailaddress1: 'sales@contoso.example', accountcategorycode: 2, creditlimit: 68000 } },
    { entityName: 'account', id: 'acc-3', properties: { accountid: 'acc-3', name: 'Asteria Manufacturing', address1_city: 'Osaka', telephone1: '+81 6 5550 0110', creditlimit: 92000 } },
  ],
  contact: [
    { entityName: 'contact', id: 'con-1', properties: { contactid: 'con-1', fullname: 'Mara Hoffmann', firstname: 'Mara', lastname: 'Hoffmann', jobtitle: 'Operations Director', mobilephone: '+49 170 555 0183', emailaddress1: 'mara@northwind.example', parentcustomerid: lookup('acc-1', 'account', 'Northwind Field Services') } },
    { entityName: 'contact', id: 'con-2', properties: { contactid: 'con-2', fullname: 'Diego Santos', firstname: 'Diego', lastname: 'Santos', jobtitle: 'Head of Stores', mobilephone: '+34 600 555 234', emailaddress1: 'diego@contoso.example', parentcustomerid: lookup('acc-2', 'account', 'Contoso Retail Group') } },
  ],
  task: [
    { entityName: 'task', id: 'task-1', properties: { activityid: 'task-1', subject: 'Prepare renewal proposal', scheduledend: iso(1, 16), prioritycode: 2, statecode: 0, regardingobjectid: lookup('acc-1', 'account', 'Northwind Field Services') } },
  ],
  phonecall: [
    { entityName: 'phonecall', id: 'call-1', properties: { activityid: 'call-1', subject: 'Quarterly check-in', scheduledend: iso(-2, 11), directioncode: true, statecode: 1, regardingobjectid: lookup('acc-2', 'account', 'Contoso Retail Group') } },
  ],
  email: [
    { entityName: 'email', id: 'mail-1', properties: { activityid: 'mail-1', subject: 'Site rollout summary', createdon: iso(-1, 14), directioncode: true, statecode: 1, regardingobjectid: lookup('acc-1', 'account', 'Northwind Field Services') } },
  ],
  appointment: [
    { entityName: 'appointment', id: 'apt-1', properties: { activityid: 'apt-1', subject: 'Northwind discovery workshop', scheduledstart: iso(0, 10), scheduledend: iso(0, 11), location: 'Berlin HQ', statecode: 3, regardingobjectid: lookup('acc-1', 'account', 'Northwind Field Services'), ownerid: lookup('user-1', 'systemuser', 'Ada Lovelace') } },
    { entityName: 'appointment', id: 'apt-2', properties: { activityid: 'apt-2', subject: 'Store modernization review', scheduledstart: iso(3, 13), scheduledend: iso(3, 14), location: 'Madrid', statecode: 3, regardingobjectid: lookup('acc-2', 'account', 'Contoso Retail Group'), ownerid: lookup('user-1', 'systemuser', 'Ada Lovelace') } },
  ],
  systemuser: [
    { entityName: 'systemuser', id: 'user-1', properties: { systemuserid: 'user-1', fullname: 'Ada Lovelace', internalemailaddress: 'ada@resco.example' } },
    { entityName: 'systemuser', id: 'user-2', properties: { systemuserid: 'user-2', fullname: 'Grace Hopper', internalemailaddress: 'grace@resco.example' } },
  ],
}

const comparable = (value: CrmValue) => value instanceof Date ? value.getTime() : typeof value === 'object' && value ? normalizeId(value.id) : value
const dateTime = (value: unknown) => value instanceof Date ? value.getTime() : typeof value === 'number' ? value : new Date(String(value)).getTime()
const matches = (value: CrmValue, condition: Condition) => {
  const left = comparable(value)
  const right = comparable(condition.value as CrmValue)
  if (condition.op === 'eq') return left === right
  if (condition.op === 'ne') return left !== right
  if (condition.op === 'null') return value == null
  if (condition.op === 'not-null') return value != null
  if (condition.op === 'like') return String(left ?? '').toLowerCase().includes(String(right ?? '').replace(/%/g, '').toLowerCase())
  if (condition.op === 'in') {
    const values = Array.isArray(condition.value) ? condition.value : [condition.value]
    return values.some((item) => comparable(item as CrmValue) === left)
  }
  const leftTime = dateTime(left)
  const rightTime = dateTime(right)
  if (condition.op === 'ge') return leftTime >= rightTime
  if (condition.op === 'gt') return leftTime > rightTime
  if (condition.op === 'le') return leftTime <= rightTime
  if (condition.op === 'lt') return leftTime < rightTime
  return true
}

export class MockDataAdapter implements DataAdapter {
  readonly kind = 'mock'
  private readonly store: Record<EntityName, CrmRecord[]>
  private readonly files = new Map<string, string>()

  constructor(seed: Record<EntityName, CrmRecord[]> = sampleData) {
    this.store = structuredClone(seed)
  }

  async query(entity: EntityName, options: QueryOptions = {}): Promise<CrmRecord[]> {
    let rows = this.store[entity].filter((row) => (options.conditions ?? []).every((condition) => matches(row.properties[condition.field], condition)))
    if (options.search) {
      const term = options.search.toLowerCase()
      rows = rows.filter((row) => (options.searchFields ?? []).some((field) => String(row.properties[field] ?? '').toLowerCase().includes(term)))
    }
    if (options.orderBy) {
      const field = options.orderBy
      rows.sort((a, b) => String(a.properties[field] ?? '').localeCompare(String(b.properties[field] ?? '')))
      if (options.desc) rows.reverse()
    }
    const start = ((options.page ?? 1) - 1) * (options.pageSize ?? 50)
    return structuredClone(rows.slice(start, start + (options.pageSize ?? 50)))
  }

  async load(entity: EntityName, id: string): Promise<CrmRecord> {
    const row = this.store[entity].find((item) => normalizeId(item.id) === normalizeId(id))
    if (!row) throw new Error(`Record not found: ${id}`)
    return structuredClone(row)
  }

  async save(entity: EntityName, id: string | undefined, properties: CrmProperties): Promise<CrmRecord> {
    const existing = id && this.store[entity].find((item) => normalizeId(item.id) === normalizeId(id))
    if (existing) {
      existing.properties = { ...existing.properties, ...properties }
      return structuredClone(existing)
    }
    const nextId = id ?? `${entity}-${Date.now()}`
    const row = { entityName: entity, id: nextId, properties: { ...properties, [entities[entity].idField]: nextId } }
    this.store[entity].push(row)
    return structuredClone(row)
  }

  async delete(entity: EntityName, id: string): Promise<void> {
    this.store[entity] = this.store[entity].filter((item) => normalizeId(item.id) !== normalizeId(id))
  }

  async synchronize(): Promise<void> {}
  async request(input: HttpRequest): Promise<HttpResponse> {
    return {
      status: 200,
      text: JSON.stringify({ choices: [{ message: { content: `## Mock summary\n\nNative request ready for ${input.url}.` } }] }),
    }
  }
  async openUrl(url: string): Promise<void> { window.open(url, '_blank', 'noopener,noreferrer') }
  async openSetup(): Promise<void> { console.info('[mock] openSetup: would open native Setup screen to switch apps/organizations') }
  async readSettingsFile(fileName: string): Promise<string | null> { return this.files.get(fileName) ?? null }
  async writeSettingsFile(fileName: string, content: string): Promise<void> { this.files.set(fileName, content) }
}

export const hasMobileCrm = () => typeof MobileCRM !== 'undefined' && Boolean(MobileCRM.bridge)
export const createDataAdapter = (): DataAdapter => hasMobileCrm() ? new MobileCrmAdapter() : new MockDataAdapter()
