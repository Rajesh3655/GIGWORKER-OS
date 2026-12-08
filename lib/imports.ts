import Papa from 'papaparse'
import { incomeFields, parseMoney } from './finance'
import { earningForm } from './validation'

export const statementHeaders = ['work_date', ...incomeFields, 'minutes', 'deliveries', 'notes']

export const importConnector = {
  method: 'manual and CSV',
  status: 'Manual and CSV only',
  history: 'CSV import history',
  authorizedSync: false,
} as const

export function parseStatement(text: string, platform_id: string) {
  const csv = Papa.parse<Record<string, string>>(text, { header: true, skipEmptyLines: 'greedy',
    transformHeader: header => header.trim().toLowerCase() })
  if (csv.errors.length) throw new Error('The statement contains malformed CSV rows.')
  const headers = csv.meta.fields ?? []
  if (Object.keys(csv.meta.renamedHeaders ?? {}).length || !headers.includes('work_date') || !headers.includes('base') ||
    headers.some(header => !statementHeaders.includes(header))) {
    throw new Error('Use the template headers. Work date and base earnings are required.')
  }
  if (!csv.data.length || csv.data.length > 500) throw new Error('Upload between 1 and 500 earnings rows.')
  return csv.data.map((row, index) => {
    const values = Object.fromEntries(incomeFields.map(field => [field, row[field]?.trim() ?? '']))
    const data = earningForm.safeParse({
      ...values, platform_id, work_date: row.work_date?.trim(), minutes: row.minutes?.trim() ?? '',
      deliveries: row.deliveries?.trim() ?? '', notes: row.notes ?? '', source: 'imported',
    })
    if (!row.base?.trim() || !data.success) {
      const field = data.success ? 'base' : String(data.error.issues[0]?.path[0] ?? '')
      throw new Error(`Check row ${index + 2} (${field.replaceAll('_', ' ')}).`)
    }
    const money = Object.fromEntries(incomeFields.map(field => [field, parseMoney(data.data[field])]))
    return { ...money, work_date: data.data.work_date, minutes: Number(data.data.minutes),
      deliveries: Number(data.data.deliveries), notes: data.data.notes }
  })
}
