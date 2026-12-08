import Papa from 'papaparse'
import { addDays, addMonths, bounds } from './dates'
import { daily, income, money, moneyInput, summarize, type Ledger } from './finance'

export const ranges = [
  ['today', 'Today'], ['yesterday', 'Yesterday'], ['last7', 'Last 7 days'], ['last30', 'Last 30 days'],
  ['week', 'This week'], ['month', 'This month'], ['previous', 'Previous month'], ['custom', 'Custom'],
] as const
export type Range = typeof ranges[number][0]

export function period(current: string, value: Exclude<Range, 'custom'>) {
  switch (value) {
    case 'week': return { ...bounds(current, 'week'), end: current }
    case 'month': return { ...bounds(current, 'month'), end: current }
    case 'previous': return bounds(addMonths(current, -1), 'month')
    case 'last7': return { start: addDays(current, -6), end: current }
    case 'last30': return { start: addDays(current, -29), end: current }
    case 'yesterday': { const date = addDays(current, -1); return { start: date, end: date } }
    case 'today': return { start: current, end: current }
  }
}

export function breakdown<T>(rows: T[], key: (row: T) => string, amount: (row: T) => number) {
  const values = new Map<string, number>()
  for (const row of rows) {
    const name = key(row)
    values.set(name, (values.get(name) ?? 0) + amount(row))
  }
  return [...values.entries()].sort((a, b) => b[1] - a[1])
}

export function report(ledger: Ledger, start: string, end: string) {
  const days = daily(ledger, start, end)
  const earnings = ledger.earnings.filter(row => row.work_date >= start && row.work_date <= end)
  const expenses = ledger.expenses.filter(row => row.work_date >= start && row.work_date <= end)
  return {
    days, earnings, expenses, total: summarize(days),
    platformIncome: breakdown(earnings, row => row.platform_id, income),
    categoryExpenses: breakdown(expenses, row => row.category, row => row.amount),
  }
}

export function reportCSV(data: ReturnType<typeof report>, platform: (id: string | null) => string) {
  return Papa.unparse({
    fields: ['date', 'kind', 'platform', 'amount_INR', 'status', 'category', 'payment', 'note'],
    data: [
      ...data.earnings.map(row => [row.work_date, 'earning', platform(row.platform_id), moneyInput(income(row)), row.source, '', '', row.notes]),
      ...data.expenses.map(row => [row.work_date, 'expense', platform(row.platform_id), moneyInput(row.amount), 'recorded', row.category, row.payment, row.notes]),
      ...data.days.map(row => [row.date, 'profit', 'All platforms', moneyInput(row.profit), row.actual ? 'actual' : 'provisional', '', '', '']),
    ],
  }, { escapeFormulae: true })
}

export function reportHtml(data: ReturnType<typeof report>, start: string, end: string, platform: (id: string) => string) {
  const escaped = (text: string) => text.replace(/[&<>"']/g, value => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[value] ?? value)
  const list = (rows: [string, number][], label: (name: string) => string) => rows.length
    ? '<ul>' + rows.map(([name, total]) => `<li>${escaped(label(name))} · ${money(total)}</li>`).join('') + '</ul>'
    : '<p>No records in this period.</p>'
  const { total } = data
  return `<!doctype html><html lang="en"><meta charset="utf-8"><title>GigWorker OS report</title>
<style>body{font:16px system-ui;color:#192720;margin:44px}h1,h2{color:#143e2e}th,td{text-align:left;padding:7px;border-bottom:1px solid #ccc}</style>
<h1>GigWorker OS · Financial report</h1><p>${escaped(start)} to ${escaped(end)}</p>
<p>Earnings ${money(total.earnings)} · Incentives ${money(total.incentives)} · Expenses ${money(total.expenses)}</p>
<p>${total.actual ? 'Actual' : 'Provisional'} profit ${money(total.profit)} · ${total.working} working days · ${(total.minutes / 60).toFixed(1)} hours</p>
<p>Average earnings per active date ${money(total.averageIncome)} · Average ${total.actual ? 'actual' : 'provisional'} profit ${money(total.averageProfit)}</p>
${total.best ? `<p>Best earning date ${total.best.date} · ${money(total.best.earnings)}</p>` : ''}
<h2>Platform earnings</h2>${list(data.platformIncome, platform)}
<h2>Expense categories</h2>${list(data.categoryExpenses, value => value)}
<h2>Daily totals</h2><table><thead><tr><th>Date</th><th>Earnings</th><th>Expenses</th><th>Profit</th><th>Status</th></tr></thead>
<tbody>${data.days.map(day => `<tr><td>${day.date}</td><td>${money(day.earnings)}</td><td>${money(day.expenses)}</td><td>${money(day.profit)}</td><td>${day.actual ? 'Actual' : 'Provisional'}</td></tr>`).join('')}</tbody></table>
</html>`
}
