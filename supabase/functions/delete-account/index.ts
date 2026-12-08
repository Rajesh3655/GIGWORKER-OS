import { createClient } from 'npm:@supabase/supabase-js@2'
const headers = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type, x-supabase-api-version',
}
const reply = (body: object, status = 200) => Response.json(body, { status, headers })

Deno.serve(async request => {
  if (request.method === 'OPTIONS') return new Response('ok', { headers })
  if (request.method !== 'POST') return reply({ error: 'Method not allowed' }, 405)
  try {
    const bearer = request.headers.get('Authorization')?.match(/^Bearer (\S+)$/i)?.[1]
    if (!bearer) return reply({ error: 'Sign in required' }, 401)
    const url = Deno.env.get('SUPABASE_URL')!
    const auth = createClient(url, Deno.env.get('SUPABASE_ANON_KEY')!)
    const { data, error } = await auth.auth.getUser(bearer)
    if (error || !data.user) return reply({ error: 'Sign in required' }, 401)
    const id = data.user.id
    const admin = createClient(url, Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!)
    const receipts = admin.storage.from('receipts')
    while (true) {
      const page = await receipts.list(id, { limit: 100 })
      if (page.error) throw page.error
      if (!page.data.length) break
      const removed = await receipts.remove(page.data.map(file => `${id}/${file.name}`))
      if (removed.error || !removed.data?.length) throw new Error('Could not remove receipts')
    }
    const removed = await admin.auth.admin.deleteUser(id)
    if (removed.error) throw removed.error
    return reply({ deleted: true })
  } catch {
    return reply({ error: 'Account deletion could not be completed. Try again.' }, 500)
  }
})
