import { z } from 'zod'
import { categories, payments } from './catalog'
import { isDate, today } from './dates'
import { parseMoney } from './finance'

export const workDate = z.string().refine(value => isDate(value) && value <= today(), 'Use a valid date up to today (YYYY-MM-DD).')
const amount = z.string().refine(value => parseMoney(value) !== null, 'Enter ₹0–₹10,00,000 with up to two decimal places.')
const optionalAmount = z.string().transform(value => value.trim() || '0').pipe(amount)
const whole = (max: number) => z.string().regex(/^\d*$/, 'Enter a whole number.').refine(value => Number(value) <= max, `Enter a value up to ${max}.`)
export const earningForm = z.object({
  platform_id: z.uuid(), work_date: workDate, base: optionalAmount, incentives: optionalAmount,
  bonuses: optionalAmount, tips: optionalAmount, other: optionalAmount, deductions: optionalAmount,
  minutes: whole(1440), deliveries: whole(9999), notes: z.string().trim().max(500),
  source: z.enum(['manual', 'imported', 'confirmed', 'estimated']),
})
export const expenseForm = z.object({
  platform_id: z.union([z.literal(''), z.uuid()]), work_date: workDate,
  amount: amount.refine(value => (parseMoney(value) ?? 0) > 0, 'Enter an amount greater than zero.'),
  category: z.enum(categories), payment: z.enum(payments), notes: z.string().trim().max(500),
})
