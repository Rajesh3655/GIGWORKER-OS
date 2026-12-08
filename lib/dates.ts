const datePattern = /^\d{4}-\d{2}-\d{2}$/

export function isDate(value: string) {
  if (!datePattern.test(value) || value.slice(0, 4) < '1900' || value.slice(0, 4) > '2200') return false
  const date = new Date(value + 'T00:00:00Z')
  return !Number.isNaN(date.getTime()) && date.toISOString().slice(0, 10) === value
}

export function today(now = new Date()) {
  const parts = new Intl.DateTimeFormat('en-CA', {
    timeZone: 'Asia/Kolkata', year: 'numeric', month: '2-digit', day: '2-digit',
  }).formatToParts(now)
  return ['year', 'month', 'day'].map(type => parts.find(part => part.type === type)?.value).join('-')
}

function utc(date: string) { return new Date(date + 'T00:00:00Z') }
function iso(date: Date) { return date.toISOString().slice(0, 10) }

export function addDays(date: string, days: number) {
  const result = utc(date)
  result.setUTCDate(result.getUTCDate() + days)
  return iso(result)
}

export function addMonths(date: string, months: number) {
  const result = utc(date.slice(0, 7) + '-01')
  result.setUTCMonth(result.getUTCMonth() + months)
  return iso(result)
}

export function bounds(date: string, period: 'week' | 'month') {
  const start = period === 'week'
    ? addDays(date, -((utc(date).getUTCDay() + 6) % 7))
    : date.slice(0, 7) + '-01'
  return { start, end: period === 'week' ? addDays(start, 6) : addDays(addMonths(start, 1), -1) }
}

export function datesBetween(start: string, end: string) {
  const dates: string[] = []
  for (let date = start; date <= end; date = addDays(date, 1)) dates.push(date)
  return dates
}

export function dateLabel(date: string, options: Intl.DateTimeFormatOptions = { day: 'numeric', month: 'short' }) {
  return new Intl.DateTimeFormat('en-IN', { ...options, timeZone: 'UTC' }).format(utc(date))
}
