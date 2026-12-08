import type { ReactNode } from 'react'
import { router } from 'expo-router'
import { useIsMutating } from '@tanstack/react-query'
import { useNetInfo } from '@react-native-community/netinfo'
import { useAccount } from '@/lib/ledger'
import { supabase } from '@/lib/supabase'
import { Onboarding } from '@/features/auth'
import { Button, Loading, Notice, Page } from './ui'

export function AccountGate({ children }: { children: ReactNode }) {
  const account = useAccount()
  const network = useNetInfo()
  const saving = useIsMutating()
  if (!account.data && account.fetchStatus === 'paused') return <Page><Notice warning>You’re offline. Connect to load your records.</Notice>
    <Button label="Sign out" onPress={() => { void supabase?.auth.signOut({ scope: 'local' }) }} /></Page>
  if (account.isPending) return <Loading />
  if (!account.data) return <Page><Notice warning>We couldn’t load your account.</Notice>
    <Button label="Retry" onPress={() => { void account.refetch() }} />
    <Button label="Sign out" tone="plain" onPress={() => { void supabase?.auth.signOut({ scope: 'local' }) }} />
  </Page>
  if (!account.data.profile) return <Onboarding account={account.data} />
  if (network.isConnected === false || network.isInternetReachable === false) {
    return <><Notice warning>{saving ? 'Offline. Changes will resume while this app is open.' : 'Offline. Showing records loaded in this session.'}</Notice>{children}</>
  }
  return <>{account.isError && <Button label="Refresh records" onPress={() => { void account.refetch() }} />}{children}</>
}

export function goEntry(kind: 'earning' | 'expense', date?: string, id?: string) {
  router.push({ pathname: '/entry', params: { kind, ...(date ? { date } : {}), ...(id ? { id } : {}) } })
}
