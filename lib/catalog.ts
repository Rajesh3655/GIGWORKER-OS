export const providers = [
  ['swiggy', 'Swiggy'], ['zomato', 'Zomato'], ['rapido', 'Rapido'], ['zepto', 'Zepto'],
  ['blinkit', 'Blinkit'], ['amazon-flex', 'Amazon Flex'], ['flipkart', 'Flipkart'],
  ['independent', 'Independent work'], ['other', 'Other platform'],
] as const

export const categories = [
  'Petrol', 'Diesel', 'EV charging', 'Vehicle servicing', 'Vehicle repairs', 'Tyres',
  'Mobile recharge', 'Internet', 'Food', 'Parking', 'Insurance', 'Other',
] as const

export const payments = ['Cash', 'UPI', 'Card', 'Bank transfer', 'Other'] as const

export const lineLabels = {
  base: 'Base earnings', incentives: 'Incentives', bonuses: 'Bonuses', tips: 'Tips',
  other: 'Other income', deductions: 'Deductions',
} as const
