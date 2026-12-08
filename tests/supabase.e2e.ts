import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import { test } from 'node:test'
import { createClient } from '@supabase/supabase-js'
import { today } from '../lib/dates'

test('local Supabase verifies OTP, runs ledger and storage operations, and isolates two users', async () => {
  const url = process.env.EXPO_PUBLIC_SUPABASE_URL ?? ''
  const key = process.env.EXPO_PUBLIC_SUPABASE_PUBLISHABLE_KEY ?? ''
  assert.ok(url && key && ['localhost', '127.0.0.1'].includes(new URL(url).hostname), 'Set local Supabase URL and key.')
  const verify = async (phone: string, token: string) => {
    const client = createClient(url, key, { auth: { persistSession: false, autoRefreshToken: false } })
    const start = await client.auth.signInWithOtp({ phone })
    assert.equal(start.error, null)
    const finish = await client.auth.verifyOtp({ phone, token, type: 'sms' })
    assert.equal(finish.error, null)
    assert.ok(finish.data.user)
    return { client, id: finish.data.user.id }
  }
  const first = await verify('+919000000001', '135790')
  const second = await verify('+919000000002', '246802')
  const tag = Date.now().toString(16)
  const created = await first.client.from('platforms').insert({ name: 'Test ' + tag, provider: 'other' }).select('id').single()
  assert.equal(created.error, null)
  assert.ok(created.data)
  const id = created.data.id as string
  const path = first.id + '/' + tag + '.png'
  let expenseId: string | undefined
  try {
    const hidden = await second.client.from('platforms').select('id').eq('id', id)
    assert.deepEqual(hidden.data, [])
    const forged = await second.client.from('earnings').insert({ platform_id: id, work_date: today(), base: 200 })
    assert.equal(forged.error?.code, '23503')
    const uploaded = await first.client.storage.from('receipts').upload(path, await readFile('assets/icon.png'), { contentType: 'image/png' })
    assert.equal(uploaded.error, null)
    const blocked = await second.client.storage.from('receipts').download(path)
    assert.ok(blocked.error)
    const owner = await first.client.storage.from('receipts').download(path)
    assert.ok(owner.data?.size)
    const cost = await first.client.from('expenses').insert({ platform_id: id, work_date: today(), receipt_path: path, amount: 100, category: 'Petrol', payment: 'Cash' }).select('id').single()
    assert.equal(cost.error, null)
    expenseId = cost.data?.id
    assert.ok(expenseId)
    const steal = await second.client.from('expenses').update({ amount: 999 }).eq('id', expenseId).select('id')
    assert.deepEqual(steal.data, [])
    const check = await first.client.from('expenses').select('amount').eq('id', expenseId).single()
    assert.equal(check.data?.amount, 100)

    const noSession = await fetch(url + '/functions/v1/delete-account', { method: 'POST', headers: { apikey: key } })
    assert.equal(noSession.status, 401)
    const ownProfile = await second.client.from('profiles').insert({
      full_name: 'Another Test Rider', city: 'Bengaluru', locale: 'en', vehicle: 'Scooter',
    })
    assert.equal(ownProfile.error, null)
    const secondPath = second.id + '/' + tag + '.png'
    const secondReceipt = await second.client.storage.from('receipts').upload(secondPath, await readFile('assets/icon.png'), { contentType: 'image/png' })
    assert.equal(secondReceipt.error, null)
    const classification = await second.client.functions.invoke('assistant-intent', { body: { question: 'How did the last few shifts go?' } })
    assert.equal(classification.error, null)
    assert.deepEqual(classification.data, { intent: null })
    const deletion = await second.client.functions.invoke('delete-account', { body: {} })
    assert.equal(deletion.error, null)
    assert.deepEqual(deletion.data, { deleted: true })
    assert.ok((await second.client.auth.getUser()).error)
    assert.ok((await second.client.storage.from('receipts').download(secondPath)).error)
    assert.deepEqual((await second.client.from('profiles').select('*')).data, [])
  } finally {
    if (expenseId) await first.client.from('expenses').delete().eq('id', expenseId)
    await first.client.storage.from('receipts').remove([path])
    await first.client.from('platforms').delete().eq('id', id)
  }
})
