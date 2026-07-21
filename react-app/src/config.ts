export type EntityName = 'account' | 'contact' | 'task' | 'phonecall' | 'email' | 'appointment' | 'systemuser'
export type FieldType = 'text' | 'memo' | 'datetime' | 'money' | 'picklist' | 'lookup' | 'boolean' | 'readonly'
export type Condition = { field: string; op: string; value?: unknown }
export type FilterConfig = { id: string; label: string; conditions: Condition[] | (() => Condition[]) }
export type FieldConfig = {
  name: string
  label: string
  type: FieldType
  required?: boolean
  targets?: EntityName[]
  options?: Record<number, string>
}
export type EntityConfig = {
  logicalName: EntityName
  idField: string
  displayName: string
  singular: string
  primaryField: string
  color: string
  tint: string
  isActivity?: boolean
  list: {
    columns: string[]
    searchFields: string[]
    filters: FilterConfig[]
    orderBy: string
    desc: boolean
  }
  form: {
    sections: { label: string; pipeline?: boolean; fields: FieldConfig[] }[]
    showTimeline?: boolean
    /** Cross-field validation run before save; returns an i18n key, or null if valid. */
    validate?: (props: Record<string, unknown>) => string | null
  }
}

export const pipeline = {
  fields: { stage: 'accountcategorycode', value: 'creditlimit', closeDate: null, probability: null, nextStep: null },
  stageOptions: { 1: 'Preferred Customer', 2: 'Standard' } as Record<number, string>,
  stageColors: ['#0066cc', '#8931b1', '#f25481', '#f2a854', '#00a88e', '#94a3b8'],
}

export const optionSets = {
  prioritycode: { 0: 'Low', 1: 'Normal', 2: 'High' },
  accountcategorycode: pipeline.stageOptions,
  preferredcontactmethodcode: { 1: 'Any', 2: 'Email', 3: 'Phone', 4: 'Fax', 5: 'Mail' },
  activity_statecode: { 0: 'Open', 1: 'Completed', 2: 'Canceled', 3: 'Scheduled' },
  account_statecode: { 0: 'Active', 1: 'Inactive' },
  industrycode: {
    1: 'Accounting', 2: 'Agriculture', 3: 'Publishing', 4: 'Brokers', 5: 'Building Supply Retail',
    6: 'Business Services', 7: 'Consulting', 8: 'Consumer Services', 9: 'Design & Creative',
    10: 'Distribution', 11: 'Healthcare', 12: 'Manufacturing', 13: 'Hospitality',
    14: 'Entertainment Retail', 15: 'Equipment Rental', 16: 'Financial', 20: 'Insurance',
    21: 'Legal Services', 27: 'Social Services', 30: 'Transportation', 31: 'Utilities',
    32: 'Vehicle Retail', 33: 'Wholesale',
  },
}

const all: FilterConfig = { id: 'all', label: 'All', conditions: [] }
const activityFilters: FilterConfig[] = [
  all,
  { id: 'open', label: 'Open', conditions: [{ field: 'statecode', op: 'eq', value: 0 }] },
  { id: 'done', label: 'Completed', conditions: [{ field: 'statecode', op: 'eq', value: 1 }] },
]
const general = (fields: FieldConfig[]) => [{ label: 'General', fields }]
const activity = (label: string, fields: FieldConfig[]) => ({
  sections: [{ label, fields: [
    { name: 'subject', label: 'Subject', type: 'text', required: true },
    { name: 'description', label: 'Description', type: 'memo' },
    ...fields,
    { name: 'regardingobjectid', label: 'Regarding', type: 'lookup', targets: ['account', 'contact'] },
    { name: 'statecode', label: 'Status', type: 'picklist', options: {
      0: optionSets.activity_statecode[0],
      1: optionSets.activity_statecode[1],
      2: optionSets.activity_statecode[2],
    } },
    { name: 'ownerid', label: 'Owner', type: 'lookup', targets: ['systemuser'] },
  ] as FieldConfig[] }],
})

export const entities: Record<EntityName, EntityConfig> = {
  account: {
    logicalName: 'account', idField: 'accountid', displayName: 'Accounts', singular: 'Account',
    primaryField: 'name', color: '#0066cc', tint: '#e5f0fb',
    list: {
      columns: ['name', 'address1_city', 'telephone1', 'emailaddress1', 'accountcategorycode', 'creditlimit'],
      searchFields: ['name', 'address1_city', 'emailaddress1'],
      filters: [
        all,
        { id: 'stage1', label: 'Preferred Customer', conditions: [{ field: 'accountcategorycode', op: 'eq', value: 1 }] },
        { id: 'stage2', label: 'Standard', conditions: [{ field: 'accountcategorycode', op: 'eq', value: 2 }] },
        { id: 'nostage', label: 'No stage', conditions: [{ field: 'accountcategorycode', op: 'null' }] },
      ],
      orderBy: 'name', desc: false,
    },
    form: {
      sections: [
        ...general([
          { name: 'name', label: 'Account Name', type: 'text', required: true },
          { name: 'telephone1', label: 'Main Phone', type: 'text' },
          { name: 'emailaddress1', label: 'Email', type: 'text' },
          { name: 'websiteurl', label: 'Website', type: 'text' },
          { name: 'industrycode', label: 'Industry', type: 'picklist', options: optionSets.industrycode },
          { name: 'ownerid', label: 'Owner', type: 'lookup', targets: ['systemuser'] },
        ]),
        { label: 'Sales Pipeline', pipeline: true, fields: [
          { name: 'accountcategorycode', label: 'Sales Stage', type: 'picklist', options: pipeline.stageOptions },
          { name: 'creditlimit', label: 'Estimated Value', type: 'money' },
        ] },
        { label: 'Address', fields: [
          { name: 'address1_line1', label: 'Street', type: 'text' },
          { name: 'address1_city', label: 'City', type: 'text' },
          { name: 'address1_postalcode', label: 'ZIP', type: 'text' },
          { name: 'address1_country', label: 'Country', type: 'text' },
        ] },
      ],
      showTimeline: true,
    },
  },
  contact: {
    logicalName: 'contact', idField: 'contactid', displayName: 'Contacts', singular: 'Contact',
    primaryField: 'fullname', color: '#8931b1', tint: '#f3e9f9',
    list: {
      columns: ['fullname', 'jobtitle', 'parentcustomerid', 'mobilephone', 'emailaddress1'],
      searchFields: ['fullname', 'emailaddress1', 'jobtitle'],
      filters: [
        all,
        { id: 'email', label: 'Has email', conditions: [{ field: 'emailaddress1', op: 'not-null' }] },
        { id: 'phone', label: 'Has phone', conditions: [{ field: 'mobilephone', op: 'not-null' }] },
        { id: 'company', label: 'Has company', conditions: [{ field: 'parentcustomerid', op: 'not-null' }] },
      ],
      orderBy: 'fullname', desc: false,
    },
    form: {
      sections: general([
        { name: 'firstname', label: 'First Name', type: 'text' },
        { name: 'lastname', label: 'Last Name', type: 'text', required: true },
        { name: 'jobtitle', label: 'Job Title', type: 'text' },
        { name: 'parentcustomerid', label: 'Company', type: 'lookup', targets: ['account'] },
        { name: 'mobilephone', label: 'Mobile Phone', type: 'text' },
        { name: 'telephone1', label: 'Business Phone', type: 'text' },
        { name: 'emailaddress1', label: 'Email', type: 'text' },
        { name: 'preferredcontactmethodcode', label: 'Preferred Contact Method', type: 'picklist', options: optionSets.preferredcontactmethodcode },
        { name: 'ownerid', label: 'Owner', type: 'lookup', targets: ['systemuser'] },
      ]),
    },
  },
  task: {
    logicalName: 'task', idField: 'activityid', displayName: 'Tasks', singular: 'Task', primaryField: 'subject',
    color: '#00806d', tint: '#ddf5f0', isActivity: true,
    list: { columns: ['subject', 'scheduledend', 'prioritycode', 'regardingobjectid', 'statecode'], searchFields: ['subject'], filters: activityFilters, orderBy: 'scheduledend', desc: true },
    form: activity('Task', [
      { name: 'scheduledend', label: 'Due Date', type: 'datetime' },
      { name: 'prioritycode', label: 'Priority', type: 'picklist', options: optionSets.prioritycode },
    ]),
  },
  phonecall: {
    logicalName: 'phonecall', idField: 'activityid', displayName: 'Phone Calls', singular: 'Phone Call', primaryField: 'subject',
    color: '#c77414', tint: '#fceedc', isActivity: true,
    list: { columns: ['subject', 'scheduledend', 'directioncode', 'regardingobjectid', 'statecode'], searchFields: ['subject'], filters: activityFilters, orderBy: 'scheduledend', desc: true },
    form: activity('Phone Call', [
      { name: 'scheduledend', label: 'Due', type: 'datetime' },
      { name: 'directioncode', label: 'Outgoing', type: 'boolean' },
      { name: 'prioritycode', label: 'Priority', type: 'picklist', options: optionSets.prioritycode },
    ]),
  },
  email: {
    logicalName: 'email', idField: 'activityid', displayName: 'Emails', singular: 'Email', primaryField: 'subject',
    color: '#0f6bc4', tint: '#e3effb', isActivity: true,
    list: { columns: ['subject', 'createdon', 'directioncode', 'regardingobjectid', 'statecode'], searchFields: ['subject'], filters: activityFilters, orderBy: 'createdon', desc: true },
    form: activity('Email', [{ name: 'directioncode', label: 'Outgoing', type: 'boolean' }]),
  },
  appointment: {
    logicalName: 'appointment', idField: 'activityid', displayName: 'Appointments', singular: 'Appointment', primaryField: 'subject',
    color: '#d63a6a', tint: '#fde6ee', isActivity: true,
    list: {
      columns: ['subject', 'scheduledstart', 'scheduledend', 'location', 'regardingobjectid', 'statecode'],
      searchFields: ['subject', 'location'],
      filters: [
        all,
        { id: 'today', label: 'Today', conditions: () => {
          const from = new Date(); from.setHours(0, 0, 0, 0)
          const to = new Date(from); to.setDate(to.getDate() + 1)
          return [{ field: 'scheduledstart', op: 'ge', value: from }, { field: 'scheduledstart', op: 'lt', value: to }]
        } },
        { id: 'upcoming', label: 'Upcoming', conditions: () => [{ field: 'scheduledstart', op: 'ge', value: new Date() }] },
        { id: 'past', label: 'Past', conditions: () => [{ field: 'scheduledstart', op: 'lt', value: new Date() }] },
      ],
      orderBy: 'scheduledstart', desc: true,
    },
    form: {
      ...activity('Appointment', [
      { name: 'location', label: 'Location', type: 'text' },
      { name: 'scheduledstart', label: 'Start Time', type: 'datetime', required: true },
      { name: 'scheduledend', label: 'End Time', type: 'datetime', required: true },
      { name: 'prioritycode', label: 'Priority', type: 'picklist', options: optionSets.prioritycode },
      ]),
      // Dataverse rejects appointment create/update when start > end — this bounces
      // back only during sync (long after the user has moved on), so validate up
      // front and block the save instead. Returns an i18n key, or null if valid.
      validate: (p: Record<string, unknown>) => {
        if (!p.scheduledstart || !p.scheduledend) return null
        const s = p.scheduledstart instanceof Date ? p.scheduledstart : new Date(p.scheduledstart as string)
        const e = p.scheduledend instanceof Date ? p.scheduledend : new Date(p.scheduledend as string)
        if (isNaN(s.getTime()) || isNaN(e.getTime())) return null
        return s.getTime() > e.getTime() ? 'form_appt_bad_dates' : null
      },
    },
  },
  systemuser: {
    logicalName: 'systemuser', idField: 'systemuserid', displayName: 'Users', singular: 'User', primaryField: 'fullname',
    color: '#666666', tint: '#eeeeee',
    list: { columns: ['fullname', 'internalemailaddress'], searchFields: ['fullname'], filters: [all], orderBy: 'fullname', desc: false },
    form: { sections: [] },
  },
}

export const homeTiles = [
  { kind: 'entity', entity: 'account' },
  { kind: 'entity', entity: 'contact' },
  { kind: 'calendar', label: 'Calendar' },
  { kind: 'entity', entity: 'appointment' },
] as const

export const timelineActivities = [
  { entity: 'task', dateField: 'scheduledend' },
  { entity: 'phonecall', dateField: 'scheduledend' },
  { entity: 'email', dateField: 'createdon' },
  { entity: 'appointment', dateField: 'scheduledstart' },
] as const

export const currencySymbol = '€'
export const listPageSize = 20
