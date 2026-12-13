// Admin sign-in with a mobile number (migration 3100).
// POST { phone, password } → { access_token, refresh_token } or { error }.
// The number is turned into the admin's sign-in email on the server (service role, never sent to the browser),
// then Supabase Auth checks the password as usual. Errors never say whether a number exists.
import { createClient } from 'npm:@supabase/supabase-js@2'

const url = Deno.env.get('SUPABASE_URL')!
const service = createClient(url, Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!, { auth: { persistSession: false } })
const anon = () => createClient(url, Deno.env.get('SUPABASE_ANON_KEY')!, { auth: { persistSession: false } })
const cors = { 'Access-Control-Allow-Origin': '*', 'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type', 'Access-Control-Allow-Methods': 'POST, OPTIONS' }
const reply = (body: unknown, status = 200) => new Response(JSON.stringify(body), { status, headers: { ...cors, 'Content-Type': 'application/json' } })
const WRONG = 'That mobile number and password don’t match an admin account.'

Deno.serve(async req => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: cors })
  if (req.method !== 'POST') return reply({ error: 'POST only' }, 405)
  let phone = '', password = ''
  try { ({ phone, password } = await req.json()) } catch { return reply({ error: WRONG }, 400) }
  if (typeof phone !== 'string' || typeof password !== 'string' || !phone.trim() || !password || phone.length > 20 || password.length > 200) return reply({ error: WRONG }, 400)
  const { data, error } = await service.rpc('admin_phone_login_lookup', { p_phone: phone })
  if (error) return reply({ error: 'Sign-in is unavailable right now. Try your email instead.' }, 500)
  if (data?.rate) return reply({ error: 'Too many tries with this number. Wait 15 minutes or use your email.' }, 429)
  if (!data?.ok || !data.email) return reply({ error: WRONG }, 401)
  const s = await anon().auth.signInWithPassword({ email: data.email, password })
  if (s.error || !s.data.session) return reply({ error: WRONG }, 401)
  return reply({ access_token: s.data.session.access_token, refresh_token: s.data.session.refresh_token })
})
