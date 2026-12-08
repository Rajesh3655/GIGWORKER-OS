import assert from 'node:assert/strict'
import { test } from 'node:test'
import { addMonths, bounds, datesBetween, isDate, today } from '../lib/dates'
import { type Earning, type Expense, type Ledger, daily, income, parseMoney, summarize } from '../lib/finance'
import { parseStatement } from '../lib/imports'
import { report, reportCSV, reportHtml } from '../lib/report'
import { answer } from '../lib/assistant'

const platform = '10000000-0000-4000-8000-000000000001'
const base: Earning = {
  id: 'e', platform_id: platform, work_date: '2024-02-29', base: 123456, incentives: 902,
  bonuses: 200, tips: 137, other: 15, deductions: 100, minutes: 120, deliveries: 4, source: 'manual', notes: '=SUM(A:A)',
}
const fuel: Expense = {
  id: 'x', platform_id: null, work_date: base.work_date, amount: 1234, category: 'Petrol',
  payment: 'Cash', notes: '', receipt_path: null,
}
const ledger: Ledger = { earnings: [base], expenses: [fuel], reviewed: [] }

test('paise parsing preserves cents and enforces limits', () => {
  assert.equal(parseMoney('1.01'), 101)
  assert.equal(parseMoney('0.1'), 10)
  assert.equal(parseMoney('0'), 0)
  assert.equal(parseMoney('1000000'), 100000000)
  for (const value of ['-1', '0.001', '1000000.01', '1e3', 'NaN', '1,500']) assert.equal(parseMoney(value), null)
})

test('work dates follow IST and Monday-start weeks across month and year boundaries', () => {
  assert.equal(today(new Date('2024-02-29T18:29:59Z')), '2024-02-29')
  assert.equal(today(new Date('2024-02-29T18:30:00Z')), '2024-03-01')
  assert.ok(isDate('2024-02-29'))
  assert.ok(!isDate('2025-02-29'))
  assert.ok(!isDate('2024-2-29'))
  assert.deepEqual(bounds('2024-02-29', 'month'), { start: '2024-02-01', end: '2024-02-29' })
  assert.deepEqual(bounds('2025-01-01', 'week'), { start: '2024-12-30', end: '2025-01-05' })
  assert.equal(addMonths('2024-01-31', 1), '2024-02-01')
  assert.deepEqual(datesBetween('2024-02-28', '2024-03-01'), ['2024-02-28', '2024-02-29', '2024-03-01'])
})

test('central profit calculations include shared expenses once and preserve review status', () => {
  assert.equal(income(base), 124610)
  const monthly = summarize(daily(ledger, '2024-02-01', '2024-02-29'))
  const weekly = summarize(daily(ledger, '2024-02-26', '2024-03-03'))
  assert.deepEqual(monthly, weekly)
  assert.equal(monthly.earnings, 124610)
  assert.equal(monthly.expenses, 1234)
  assert.equal(monthly.profit, 123376)
  assert.equal(monthly.perHour, 61688)
  assert.equal(monthly.perDelivery, 30844)
  assert.equal(monthly.actual, false)
  assert.equal(monthly.savings, null)
  const reviewed = { ...ledger, reviewed: [base.work_date] }
  const actual = summarize(daily(reviewed, base.work_date, base.work_date))
  assert.equal(actual.actual, true)
  assert.equal(actual.savings, 123376)
  assert.equal(daily(reviewed, base.work_date, base.work_date, platform)[0].expenses, 0)
  assert.equal(daily(reviewed, base.work_date, base.work_date, platform)[0].shared, 1234)
  assert.equal(daily(reviewed, base.work_date, base.work_date, platform)[0].actual, false)
  assert.equal(daily({ ...reviewed, earnings: [{ ...base, source: 'estimated' }] }, base.work_date, base.work_date)[0].actual, false)
})

test('an empty period has no actual profit and deductions may result in negative earnings', () => {
  assert.equal(daily(ledger, '2024-03-01', '2024-03-31').length, 0)
  assert.equal(summarize([]).actual, false)
  const loss = income({ ...base, base: 0, deductions: 10000 })
  assert.ok(loss < 0)
  assert.equal(summarize(daily({ ...ledger, earnings: [], reviewed: [fuel.work_date] }, fuel.work_date, fuel.work_date)).savings, 0)
})

test('CSV supports quoted commas, normalizes money and rejects malformed or future entries', () => {
  const rows = parseStatement('work_date,base,tips,notes\r\n2024-02-29,10.08,0.19,"shift, evening"\r\n', platform)
  assert.deepEqual(rows, [{ work_date: '2024-02-29', base: 1008, tips: 19, incentives: 0,
    bonuses: 0, other: 0, deductions: 0, minutes: 0, deliveries: 0, notes: 'shift, evening' }])
  assert.throws(() => parseStatement('work_date,base\n2200-01-01,12', platform), /row 2/)
  assert.throws(() => parseStatement('work_date,base\n2024-02-29,1.001', platform), /row 2/)
  assert.throws(() => parseStatement('work_date,base,base\n2024-02-29,10,8', platform), /headers/)
})

test('reports protect spreadsheet cells, escape PDF HTML and label assistant figures', () => {
  const range = report(ledger, '2024-02-01', '2024-02-29')
  assert.ok(reportCSV(range, () => '<test>').includes("'=SUM(A:A)"))
  const html = reportHtml(range, '2024-02-01', '2024-02-29', () => '<test>')
  assert.ok(html.includes('&lt;test&gt;'))
  assert.ok(html.includes('Provisional'))
  assert.match(answer(ledger, '2024-03-01', 'yesterday_profit', () => 'Test'), /provisional/)
})
