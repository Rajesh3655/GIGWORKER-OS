export const incomeFields = ['base', 'incentives', 'bonuses', 'tips', 'other', 'deductions'] as const
export const maxPaise = 100_000_000
export type Source = 'manual' | 'imported' | 'confirmed' | 'estimated'
export type Earning = Record<typeof incomeFields[number], number> & {
  id: string; platform_id: string; work_date: string; minutes: number; deliveries: number;
  notes: string; source: Source;
}
export type Expense = {
  id: string; platform_id: string | null; work_date: string; amount: number; category: string;
  payment: string; notes: string; receipt_path: string | null;
}
export type Ledger = { earnings: Earning[]; expenses: Expense[]; reviewed: string[] }

export function parseMoney(value: string) {
  const match = /^(\d{1,7})(?:\.(\d{1,2}))?$/.exec(value.trim())
  if (!match) return null
  const paise = Number(match[1]) * 100 + Number((match[2] ?? '').padEnd(2, '0'))
  return paise <= maxPaise ? paise : null
}

export function moneyInput(paise: number) { return (paise / 100).toFixed(2) }
export function money(paise: number, compact = false) {
  return new Intl.NumberFormat('en-IN', {
    style: 'currency', currency: 'INR', maximumFractionDigits: compact || paise % 100 === 0 ? 0 : 2,
    minimumFractionDigits: compact || paise % 100 === 0 ? 0 : 2,
    ...(compact ? { notation: 'compact' } : {}),
  }).format(paise / 100)
}

export function income(row: Earning) {
  return row.base + row.incentives + row.bonuses + row.tips + row.other - row.deductions
}

export function daily(ledger: Ledger, start: string, end: string, platform?: string) {
  const byDate = new Map<string, {
    date: string; earnings: number; expenses: number; shared: number; incentives: number;
    minutes: number; deliveries: number; working: boolean; estimated: boolean; complete: boolean;
  }>()
  const reviewed = new Set(ledger.reviewed)
  function day(date: string) {
    let value = byDate.get(date)
    if (!value) {
      value = { date, earnings: 0, expenses: 0, shared: 0, incentives: 0, minutes: 0, deliveries: 0,
        working: false, estimated: false, complete: reviewed.has(date) }
      byDate.set(date, value)
    }
    return value
  }
  for (const row of ledger.earnings) {
    if (row.work_date < start || row.work_date > end || (platform && row.platform_id !== platform)) continue
    const value = day(row.work_date)
    value.earnings += income(row)
    value.incentives += row.incentives
    value.minutes += row.minutes
    value.deliveries += row.deliveries
    value.working = true
    value.estimated ||= row.source === 'estimated'
  }
  for (const row of ledger.expenses) {
    if (row.work_date < start || row.work_date > end) continue
    if (row.platform_id === null) day(row.work_date).shared += row.amount
    if (!platform || row.platform_id === platform) day(row.work_date).expenses += row.amount
  }
  return [...byDate.values()]
    .filter(value => value.working || value.expenses || (!platform && value.shared))
    .sort((a, b) => a.date.localeCompare(b.date))
    .map(value => ({
      ...value, profit: value.earnings - value.expenses,
      actual: !platform && value.complete && !value.estimated,
    }))
}

export type Day = ReturnType<typeof daily>[number]

export function summarize(days: Day[]) {
  const totals = days.reduce((result, value) => ({
    earnings: result.earnings + value.earnings, expenses: result.expenses + value.expenses,
    incentives: result.incentives + value.incentives, minutes: result.minutes + value.minutes,
    deliveries: result.deliveries + value.deliveries, working: result.working + Number(value.working),
  }), { earnings: 0, expenses: 0, incentives: 0, minutes: 0, deliveries: 0, working: 0 })
  const profit = totals.earnings - totals.expenses
  const actual = days.length > 0 && days.every(value => value.actual)
  return {
    ...totals, profit, actual, savings: actual ? Math.max(0, profit) : null,
    averageIncome: days.length ? Math.round(totals.earnings / days.length) : 0,
    averageExpenses: days.length ? Math.round(totals.expenses / days.length) : 0,
    averageProfit: days.length ? Math.round(profit / days.length) : 0,
    perHour: totals.minutes ? Math.round(profit * 60 / totals.minutes) : null,
    perDelivery: totals.deliveries ? Math.round(profit / totals.deliveries) : null,
    expensePercentage: totals.earnings > 0 ? Math.round(totals.expenses * 100 / totals.earnings) : null,
    best: days.filter(value => value.working).reduce<Day | null>((best, value) => !best || value.earnings > best.earnings ? value : best, null),
    highestExpense: days.filter(value => value.expenses > 0).reduce<Day | null>((highest, value) => !highest || value.expenses > highest.expenses ? value : highest, null),
  }
}
