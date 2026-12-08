import { useEffect } from 'react'
import { Stack } from 'expo-router'
import { StatusBar } from 'expo-status-bar'
import { onlineManager, QueryClient, QueryClientProvider } from '@tanstack/react-query'
import NetInfo from '@react-native-community/netinfo'
import { useSession } from '@/lib/ledger'
import { supabase } from '@/lib/supabase'
import { Loading, c } from '@/components/ui'

const queryClient = new QueryClient({ defaultOptions: { queries: { retry: 1, staleTime: 30_000 } } })
onlineManager.setEventListener(setOnline => NetInfo.addEventListener(state => setOnline(state.isConnected !== false && state.isInternetReachable !== false)))

export default function Root() {
  return <QueryClientProvider client={queryClient}><Router /></QueryClientProvider>
}

function Router() {
  const { session, ready, setSession } = useSession()
  useEffect(() => {
    if (!supabase) { setSession(null); return }
    const { data: { subscription } } = supabase.auth.onAuthStateChange((_event, next) => {
      if (useSession.getState().session?.user.id !== next?.user.id) queryClient.clear()
      setSession(next)
    })
    return () => subscription.unsubscribe()
  }, [setSession])
  if (!ready) return <Loading />
  return <>
    <StatusBar style="dark" />
    <Stack screenOptions={{ headerShown: false, contentStyle: { backgroundColor: c.bg } }}>
      <Stack.Protected guard={!session}><Stack.Screen name="sign-in" /></Stack.Protected>
      <Stack.Protected guard={!!session}>
        <Stack.Screen name="(tabs)" />
        <Stack.Screen name="day" />
        <Stack.Screen name="entry" />
        <Stack.Screen name="settings" />
      </Stack.Protected>
    </Stack>
  </>
}
