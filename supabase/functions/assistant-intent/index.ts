import { createClient } from 'npm:@supabase/supabase-js@2'
const cors = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type, x-supabase-api-version',
}
const intents = ['week_income', 'month_petrol', 'yesterday_profit', 'top_platform', 'best_day', 'average_profit', 'expense_change', 'target', 'unknown']
const reply = (body: object, status = 200) => Response.json(body, { status, headers: cors })

Deno.serve(async request => {
  if (request.method === 'OPTIONS') return new Response('ok', { headers: cors })
  if (request.method !== 'POST') return reply({ error: 'Method not allowed' }, 405)
  try {
    const jwt = request.headers.get('Authorization')?.match(/^Bearer (\S+)$/i)?.[1]
    if (!jwt) return reply({ error: 'Sign in required' }, 401)
    const client = createClient(Deno.env.get('SUPABASE_URL')!, Deno.env.get('SUPABASE_ANON_KEY')!, {
      global: { headers: { Authorization: `Bearer ${jwt}` } },
    })
    const { data, error } = await client.auth.getUser(jwt)
    if (error || !data.user) return reply({ error: 'Sign in required' }, 401)
    const secret = Deno.env.get('OPENAI_API_KEY')
    if (!secret) return reply({ intent: null })
    const { question } = await request.json()
    if (typeof question !== 'string' || !question.trim() || question.length > 250) return reply({ error: 'Invalid question' }, 400)
    const use = await client.rpc('reserve_assistant_request')
    if (use.error) return reply({ error: 'Try again in a minute' }, 429)
    // Only classify a question. The provider never receives account or ledger records.
    const response = await fetch('https://api.openai.com/v1/chat/completions', {
      method: 'POST', signal: AbortSignal.timeout(8000),
      headers: { Authorization: `Bearer ${secret}`, 'Content-Type': 'application/json' },
      body: JSON.stringify({ model: Deno.env.get('OPENAI_ASSISTANT_MODEL') ?? 'gpt-4.1-mini', max_completion_tokens: 32,
        messages: [
          { role: 'system', content: `Classify the finance question. Return exactly one identifier from this list: ${intents.join(', ')}. Use unknown if unsure.` },
          { role: 'user', content: question },
        ] }),
    })
    if (!response.ok) return reply({ intent: null })
    const body = await response.json()
    const intent = body.choices?.[0]?.message?.content?.trim()
    return reply({ intent: intents.includes(intent) && intent !== 'unknown' ? intent : null })
  } catch {
    return reply({ error: 'Question classification unavailable' }, 503)
  }
})
