import type { CrmRecord, DataAdapter } from './data'
import type { Language } from './settings'

export type AiMode = 'previsit' | 'executive'
export type AccountSnapshot = {
  account: CrmRecord
  contacts: CrmRecord[]
  tasks: CrmRecord[]
  phonecalls: CrmRecord[]
  emails: CrmRecord[]
  appointments: CrmRecord[]
}
export const AI_MODES: Record<AiMode, { label: string; sections: string; rules: string; maxTokens: number }> = {
  previsit: {
    label: 'Pre-visit brief',
    sections: '## Account Snapshot\n## Key Contacts\n## Recent Activity\n## Open Items\n## Talking Points',
    rules: [
      'Total length: 150–220 words. Use short, scannable bullets, not paragraphs.',
      'Account Snapshot: 2–3 bullets covering the account, pipeline stage/value when present, and relationship health supported by the data.',
      'Key Contacts: identify 2–4 relevant contacts by real name and role; explain why each matters only when the data supports it.',
      'Recent Activity: 3–5 bullets using actual task, call, email, and appointment subjects, dates, outcomes, and locations.',
      "Open Items: name open or overdue tasks/calls with due dates, or state 'None open' when there are none.",
      'Talking Points: exactly 3 numbered, concrete conversation starters or follow-ups. Ground each in a supplied name, subject, date, or CRM fact.',
    ].join('\n'),
    maxTokens: 700,
  },
  executive: {
    label: 'Executive summary',
    sections: '## Snapshot\n## Highlights\n## Next Steps',
    rules: [
      'Total length: maximum 100 words; it must be scannable in under 15 seconds.',
      'Snapshot: exactly 1 bullet covering the account and pipeline stage/value when supplied.',
      'Highlights: 2–3 bullets covering only the most important risk, opportunity, recent touch, or key contact, using supplied names and dates.',
      'Next Steps: exactly 2 numbered actions, each grounded in a supplied CRM fact.',
      'No filler, repetition, vague claims, or generic sales advice.',
    ].join('\n'),
    maxTokens: 350,
  },
}
export const sanitizeApiKey = (key: string) => key.replace(/[^\x21-\x7E]/g, '').trim()
export const detectProvider = (key: string) => key.startsWith('sk-or-v1-') ? 'openrouter' : key.startsWith('sk-') ? 'openai' : null
export const providerConfig = (key: string) => {
  const provider = detectProvider(key)
  if (!provider) throw new Error('Use an OpenAI (sk-…) or OpenRouter (sk-or-v1-…) API key.')
  return provider === 'openai'
    ? { provider, url: 'https://api.openai.com/v1/chat/completions', model: 'gpt-4o-mini' }
    : { provider, url: 'https://openrouter.ai/api/v1/chat/completions', model: 'openrouter/free' }
}
const value = (row: CrmRecord, field: string) => {
  const result = row.properties[field]
  return result && typeof result === 'object' && 'primaryName' in result ? result.primaryName : result ?? ''
}
const rowText = (row: CrmRecord, fields: string[]) =>
  fields.map((field) => `${field}=${String(value(row, field) || 'N/A')}`).join(' | ')
const rowsText = (label: string, rows: CrmRecord[], fields: string[]) =>
  `${label} (${rows.length}):\n${rows.map((row, index) => `${index + 1}. ${rowText(row, fields)}`).join('\n') || 'None on record in this snapshot'}`

export function buildAccountPrompt(data: AccountSnapshot, mode: AiMode, language: Language) {
  const account = data.account
  const instruction = language === 'de' ? 'Answer in German.' : language === 'es' ? 'Answer in Spanish.' : language === 'ja' ? 'Answer in Japanese.' : 'Answer in English.'
  const selected = AI_MODES[mode]
  const system = [
    `Create a grounded B2B sales ${selected.label}.`,
    'Use ONLY the CRM data in the user message. Never invent, infer, or embellish facts. If information is missing, say so briefly.',
    'Ground every bullet in actual supplied contacts, tasks, calls, emails, or appointments. Cite real names, subjects, dates, statuses, and locations instead of vague summaries.',
    `Use exactly these sections in this order:\n${selected.sections}`,
    `Rules:\n${selected.rules}`,
    'Use no Markdown beyond ## headings, bullets, and numbered lists.',
    instruction,
  ].join('\n\n')
  const user = [
    `DATA SCOPE: offline Resco CRM snapshot assembled ${new Date().toISOString()}; standard Dataverse account/contact/activity tables only.`,
    `ACCOUNT:\n${rowText(account, ['name', 'accountnumber', 'telephone1', 'emailaddress1', 'websiteurl', 'industrycode', 'accountcategorycode', 'creditlimit', 'address1_line1', 'address1_city', 'address1_stateorprovince', 'address1_postalcode', 'address1_country', 'ownerid', 'createdon', 'modifiedon', 'statecode'])}`,
    rowsText('CONTACTS — recent first', data.contacts, ['fullname', 'jobtitle', 'emailaddress1', 'telephone1', 'mobilephone', 'statecode', 'modifiedon']),
    rowsText('TASKS', data.tasks, ['subject', 'description', 'scheduledend', 'statecode', 'prioritycode', 'modifiedon']),
    rowsText('PHONE CALLS', data.phonecalls, ['subject', 'description', 'directioncode', 'scheduledend', 'statecode', 'modifiedon']),
    rowsText('EMAILS', data.emails, ['subject', 'description', 'directioncode', 'statecode', 'createdon']),
    rowsText('APPOINTMENTS', data.appointments, ['subject', 'description', 'scheduledstart', 'scheduledend', 'location', 'statecode']),
  ].join('\n\n')
  return { system, user }
}

export async function gatherAccountSnapshot(adapter: DataAdapter, accountId: string, onStep?: (step: string) => void): Promise<AccountSnapshot> {
  onStep?.('Gathering account and related CRM activity')
  const account = await adapter.load('account', accountId)
  const condition = [{ field: 'regardingobjectid', op: 'eq', value: accountId }]
  const [contacts, tasks, phonecalls, emails, appointments] = await Promise.all([
    adapter.query('contact', { conditions: [{ field: 'parentcustomerid', op: 'eq', value: accountId }], orderBy: 'modifiedon', desc: true, pageSize: 25 }),
    adapter.query('task', { conditions: condition, orderBy: 'modifiedon', desc: true, pageSize: 25 }),
    adapter.query('phonecall', { conditions: condition, orderBy: 'modifiedon', desc: true, pageSize: 25 }),
    adapter.query('email', { conditions: condition, orderBy: 'createdon', desc: true, pageSize: 20 }),
    adapter.query('appointment', { conditions: condition, orderBy: 'scheduledstart', desc: true, pageSize: 25 }),
  ])
  return { account, contacts, tasks, phonecalls, emails, appointments }
}

export async function requestSummary(adapter: DataAdapter, apiKey: string, data: AccountSnapshot, mode: AiMode, language: Language) {
  const key = sanitizeApiKey(apiKey)
  if (!key) throw new Error('Add an AI API key in Settings.')
  const config = providerConfig(key)
  const prompt = buildAccountPrompt(data, mode, language)
  const body: Record<string, unknown> = {
    model: config.model,
    messages: [{ role: 'system', content: prompt.system }, { role: 'user', content: prompt.user }],
    max_tokens: AI_MODES[mode].maxTokens,
    temperature: 0.2,
  }
  if (config.provider === 'openrouter') body.provider = { zdr: true }
  const headers: Record<string, string> = { Authorization: `Bearer ${key}`, 'Content-Type': 'application/json' }
  if (config.provider === 'openrouter') Object.assign(headers, { 'HTTP-Referer': 'https://www.resco.net/', 'X-Title': 'Resco Essential Sales CRM' })
  const response = await adapter.request({ url: config.url, method: 'POST', headers, body: JSON.stringify(body) })
  let json: { error?: { message?: string }; choices?: { message?: { content?: string | { text?: string }[] } }[] }
  try { json = JSON.parse(response.text) } catch { throw new Error(`AI provider returned invalid JSON (HTTP ${response.status}).`) }
  if (response.status < 200 || response.status >= 300) throw new Error(json.error?.message ?? `AI request failed (HTTP ${response.status}).`)
  const content = json.choices?.[0]?.message?.content
  const text = typeof content === 'string' ? content : content?.map((part) => part.text ?? '').join('')
  if (!text?.trim()) throw new Error('AI provider returned an empty response.')
  return text.trim()
}

export const markdownBlocks = (markdown: string) => markdown.split('\n').map((line) => {
  if (line.startsWith('## ')) return { type: 'heading', text: line.slice(3) }
  if (/^\d+\.\s/.test(line)) return { type: 'number', text: line.replace(/^\d+\.\s*/, '') }
  if (/^[-*]\s/.test(line)) return { type: 'bullet', text: line.slice(2) }
  return { type: 'text', text: line }
})
