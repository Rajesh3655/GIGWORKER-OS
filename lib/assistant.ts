import { addDays, addMonths, bounds, dateLabel } from './dates'
import { money } from './finance'
import { report } from './report'
import type { Ledger } from './finance'

export const questions = [
  ['week_income', 'How much did I earn this week?'],
  ['month_petrol', 'How much did I spend on petrol this month?'],
  ['yesterday_profit', 'What was my profit yesterday?'],
  ['top_platform', 'Which platform earned me more?'],
  ['best_day', 'Which day was my most profitable?'],
  ['average_profit', 'What was my average daily profit this month?'],
  ['expense_change', 'Why did my expenses increase?'],
  ['target', 'What should I target next week?'],
] as const
export type Intent = typeof questions[number][0]

export function localIntent(question: string): Intent | undefined {
  const value = question.toLowerCase()
  if (value.includes('petrol')) return 'month_petrol'
  if (value.includes('platform')) return 'top_platform'
  if (value.includes('target') || value.includes('goal')) return 'target'
  if (value.includes('expense') && /increase|change|last month|more/.test(value)) return 'expense_change'
  if (/most profitable|best day/.test(value)) return 'best_day'
  if (value.includes('average') && value.includes('profit')) return 'average_profit'
  if (value.includes('yesterday') && value.includes('profit')) return 'yesterday_profit'
  if (value.includes('week') && /earn|income/.test(value)) return 'week_income'
}

export function answer(ledger: Ledger, current: string, intent: Intent, platform: (id: string) => string) {
  const month = report(ledger, bounds(current, 'month').start, current)
  const week = report(ledger, bounds(current, 'week').start, current)
  const noData = 'There are no recorded transactions in that period.'
  switch (intent) {
    case 'week_income': return week.earnings.length ? `Recorded earnings this week are ${money(week.total.earnings)}.` : noData
    case 'month_petrol': return `Recorded petrol expenses this month total ${money(month.categoryExpenses.find(([key]) => key === 'Petrol')?.[1] ?? 0)}.`
    case 'yesterday_profit': {
      const date = addDays(current, -1)
      const value = report(ledger, date, date)
      return value.days.length ? `Yesterday’s ${value.total.actual ? 'actual' : 'provisional'} profit was ${money(value.total.profit)}.` : noData
    }
    case 'top_platform': {
      const best = month.platformIncome[0]
      return best ? `${platform(best[0])} has the highest recorded earnings so far this month at ${money(best[1])}.` : noData
    }
    case 'best_day': {
      const best = month.days.filter(day => day.actual && day.working).sort((a, b) => b.profit - a.profit)[0]
      if (!best) return 'There are no reviewed working days with confirmed profit this month.'
      return `${dateLabel(best.date)} had the highest actual profit among reviewed working days this month, at ${money(best.profit)}.`
    }
    case 'average_profit': return month.days.length
      ? `Average ${month.total.actual ? 'actual' : 'provisional'} profit was ${money(month.total.averageProfit)} across ${month.days.length} dates with activity this month.` : noData
    case 'expense_change': {
      const last = bounds(addMonths(current, -1), 'month')
      const comparableEnd = addDays(last.start, Math.min(Number(current.slice(-2)), Number(last.end.slice(-2))) - 1)
      const previous = report(ledger, last.start, comparableEnd)
      const previousCategories = new Map(previous.categoryExpenses)
      const increase = month.categoryExpenses.map(([name, sum]) => [name, sum - (previousCategories.get(name) ?? 0)] as const).sort((a, b) => b[1] - a[1])[0]
      return `Recorded expenses changed by ${money(month.total.expenses - previous.total.expenses)} compared with the same dates last month.${increase && increase[1] > 0 ? ` ${increase[0]} had the largest recorded increase, at ${money(increase[1])}.` : ''} Check that both periods have complete expenses.`
    }
    case 'target': {
      const lastWeek = bounds(addDays(bounds(current, 'week').start, -1), 'week')
      const last = report(ledger, lastWeek.start, lastWeek.end)
      return last.earnings.length ? `Use last week’s recorded earnings of ${money(last.total.earnings)} as a starting point. Adjust for your planned shifts and set aside your expected work expenses first.`
        : 'Log a full week of work to get a starting point. Plan your shifts and expected expenses before setting an earnings target.'
    }
  }
}
