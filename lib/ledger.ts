import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { create } from 'zustand'
import type { Session } from '@supabase/supabase-js'
import type { Earning, Expense, Ledger } from './finance'
import { db } from './supabase'

export type Profile = {
  full_name: string; city: string; locale: string; vehicle: string;
  daily_target: number | null; savings_target: number | null;
}
export type GigPlatform = { id: string; name: string; provider: string; enabled: boolean; is_primary: boolean }
export type ImportRecord = { id: string; platform_id: string; filename: string; imported: number; duplicates: number; created_at: string }
export const useSession = create<{ session: Session | null; ready: boolean; setSession: (session: Session | null) => void }>(
  set => ({ session: null, ready: false, setSession: session => set({ session, ready: true }) }),
)

export function result<T>(response: { data: T; error: unknown }) {
  if (response.error) throw response.error
  return response.data
}

async function all<T>(table: string, fields: string, order: string): Promise<T[]> {
  const rows: T[] = []
  const size = 1000
  for (let offset = 0; ; offset += size) {
    const page = result(await db().from(table).select(fields).order(order).range(offset, offset + size - 1)) ?? []
    rows.push(...page as T[])
    if (page.length < size) return rows
  }
}

const earningFields = 'id,platform_id,work_date,base,incentives,bonuses,tips,other,deductions,minutes,deliveries,notes,source'
const expenseFields = 'id,platform_id,work_date,amount,category,payment,notes,receipt_path'

export type Account = Ledger & { profile: Profile | null; platforms: GigPlatform[]; imports: ImportRecord[] }

export function useAccount() {
  const userId = useSession(state => state.session?.user.id)
  return useQuery({
    queryKey: ['account', userId], enabled: Boolean(userId),
    queryFn: async (): Promise<Account> => {
      const profile = result(await db().from('profiles').select('full_name,city,locale,vehicle,daily_target,savings_target').maybeSingle())
      const [platforms, earnings, expenses, reviews, imports] = await Promise.all([
        all<GigPlatform>('platforms', 'id,name,provider,enabled,is_primary', 'name'),
        all<Earning>('earnings', earningFields, 'id'),
        all<Expense>('expenses', expenseFields, 'id'),
        all<{ work_date: string }>('day_reviews', 'work_date', 'work_date'),
        all<ImportRecord>('imports', 'id,platform_id,filename,imported,duplicates,created_at', 'id'),
      ])
      return { profile, platforms, earnings, expenses, reviewed: reviews.map(row => row.work_date), imports }
    },
  })
}

export function useSave<T>(action: (input: T) => Promise<unknown>) {
  const cache = useQueryClient()
  const userId = useSession(state => state.session?.user.id)
  return useMutation({
    mutationFn: action,
    onSuccess: () => cache.invalidateQueries({ queryKey: ['account', userId] }),
  })
}

export function saveRow(table: string, data: object, id?: string) {
  const target = db().from(table)
  return id ? target.update(data).eq('id', id).select('id').single() : target.insert(data).select('id').single()
}

export function platformName(account: Account, id: string | null) {
  return id ? account.platforms.find(platform => platform.id === id)?.name ?? 'Platform' : 'Shared across platforms'
}

export function errorMessage(error: unknown) {
  if (error && typeof error === 'object' && 'code' in error && error.code === '23505') return 'An identical record already exists.'
  return 'Something went wrong. Check your connection and try again.'
}
