import type { FieldConfig, FilterConfig } from './config'
import type { CrmProperties } from './data'

export const validateForm = (fields: FieldConfig[], values: CrmProperties) =>
  fields
    .filter((field) => field.required && (values[field.name] == null || values[field.name] === ''))
    .map((field) => field.label)

export const resolveFilterConditions = (filters: FilterConfig[], filterId: string) => {
  const filter = filters.find((item) => item.id === filterId)
  return typeof filter?.conditions === 'function' ? filter.conditions() : filter?.conditions ?? []
}
