import 'react-native-url-polyfill/auto'
import { createClient, processLock } from '@supabase/supabase-js'
import * as SecureStore from 'expo-secure-store'
import { AppState, Platform } from 'react-native'

const url = process.env.EXPO_PUBLIC_SUPABASE_URL
const key = process.env.EXPO_PUBLIC_SUPABASE_PUBLISHABLE_KEY

const nativeStorage = {
  async getItem(key: string) {
    const count = Number(await SecureStore.getItemAsync(key))
    if (!count || count > 32) return null
    const values = await Promise.all(Array.from({ length: count }, (_, index) => SecureStore.getItemAsync(`${key}.${index}`)))
    return values.some(value => value === null) ? null : values.join('')
  },
  async removeItem(key: string) {
    const count = Number(await SecureStore.getItemAsync(key))
    await SecureStore.deleteItemAsync(key)
    if (count > 0 && count <= 32) await Promise.all(Array.from({ length: count }, (_, index) => SecureStore.deleteItemAsync(`${key}.${index}`)))
  },
  async setItem(key: string, value: string) {
    // Encode to ASCII so the chunk size also bounds the byte size.
    const parts = encodeURIComponent(value).match(/.{1,1500}/g) ?? []
    if (parts.length > 32) throw new Error('Session exceeds storage capacity')
    await this.removeItem(key)
    for (const [index, part] of parts.entries()) await SecureStore.setItemAsync(`${key}.${index}`, part)
    await SecureStore.setItemAsync(key, String(parts.length))
  },
}

export const supabase = url && key ? createClient(url, key, {
  auth: {
    persistSession: true, autoRefreshToken: true, detectSessionInUrl: false,
    ...(Platform.OS !== 'web' ? {
      lock: processLock,
      storage: { ...nativeStorage, getItem: async (name: string) => {
        const stored = await nativeStorage.getItem(name)
        return stored === null ? null : decodeURIComponent(stored)
      } },
    } : {}),
  },
}) : null

if (supabase && Platform.OS !== 'web') {
  const client = supabase
  AppState.addEventListener('change', state => {
    if (state === 'active') void client.auth.startAutoRefresh()
    else void client.auth.stopAutoRefresh()
  })
}

export function db() {
  if (!supabase) throw new Error('Supabase is unavailable')
  return supabase
}
