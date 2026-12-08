import { execFileSync } from 'node:child_process'
import { writeFileSync } from 'node:fs'

const status = JSON.parse(execFileSync(process.env.GIGWORKER_SUPABASE_CLI || 'supabase', ['status', '-o', 'json'], {
  encoding: 'utf8',
}))
const api = process.env.GIGWORKER_LOCAL_API_URL || status.API_URL
const key = status.PUBLISHABLE_KEY || status.ANON_KEY
if (!api || !key) throw new Error('Start the local Supabase stack before creating the Expo environment.')
const url = new URL(api)
if (!['127.0.0.1', 'localhost', '10.0.2.2'].includes(url.hostname)) throw new Error('Use a local Supabase address.')
writeFileSync('.env.local', `EXPO_PUBLIC_SUPABASE_URL=${url.origin}\nEXPO_PUBLIC_SUPABASE_PUBLISHABLE_KEY=${key}\n`,
  { flag: 'wx', mode: 0o600 })
