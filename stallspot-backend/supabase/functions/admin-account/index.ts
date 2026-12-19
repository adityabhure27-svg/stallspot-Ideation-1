// Account help for the StallSpot team (Admin › Customers), migration 3400.
// POST { action, email, user_id?, full_name?, site? } with the admin's own sign-in token.
//   password_email      email the user a link to set a new password
//   password_link       make that link here, for the team to send on WhatsApp when email doesn't arrive
//   confirmation_email  send the sign-up confirmation email again
//   account_invited     create an account and email the person a link to set their password
//   invite_link         create the account (if needed) and return the link instead of emailing it
// The caller must be an admin (checked in the database with their token); every action is written to the audit log.
// The team never sees or sets passwords: the person chooses their own on the link, then accepts the Terms (18+).
import { createClient } from 'npm:@supabase/supabase-js@2'

const url = Deno.env.get('SUPABASE_URL')!
const anonKey = Deno.env.get('SUPABASE_ANON_KEY')!
const service = createClient(url, Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!, { auth: { persistSession: false } })
const anon = () => createClient(url, anonKey, { auth: { persistSession: false } })
const cors = { 'Access-Control-Allow-Origin': '*', 'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type', 'Access-Control-Allow-Methods': 'POST, OPTIONS' }
const reply = (body: unknown, status = 200) => new Response(JSON.stringify(body), { status, headers: { ...cors, 'Content-Type': 'application/json' } })
const ACTIONS = ['password_email', 'password_link', 'confirmation_email', 'account_invited', 'invite_link'] as const
type Action = typeof ACTIONS[number]

// Links send people back to the site they were made from: stallspot.in, or this project's Vercel previews.
const siteFor = (s: unknown) => typeof s === 'string' && /^https:\/\/(stallspot\.in|[a-z0-9-]+-adhi-designs\.vercel\.app)$/.test(s) ? s : 'https://stallspot.in'
const emailOk = (e: string) => /^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(e) && e.length <= 160
const friendly = (m: string) =>
  /rate limit/i.test(m) ? 'Too many emails were sent in the last hour. Use “Get a link to share” instead, or try again later.'
  : /not authorized|smtp|sending/i.test(m) ? 'The email couldn’t be sent from here. Use “Get a link to share” and send it on WhatsApp instead.'
  : /already been registered|already registered|exists/i.test(m) ? 'An account with this email already exists. Find it in Customers and send a password link instead.'
  : m

Deno.serve(async req => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: cors })
  if (req.method !== 'POST') return reply({ error: 'POST only' }, 405)
  const auth = req.headers.get('Authorization') ?? ''
  let body: { action?: string; email?: string; user_id?: string; full_name?: string; site?: string }
  try { body = await req.json() } catch { return reply({ error: 'Bad request' }, 400) }
  const action = body.action as Action
  if (!ACTIONS.includes(action)) return reply({ error: 'Unknown action' }, 400)
  const email = String(body.email ?? '').trim().toLowerCase()
  if (!emailOk(email)) return reply({ error: 'Enter a valid email address' }, 400)

  // Is the caller an admin? Checked in the database with their own token.
  const asCaller = createClient(url, anonKey, { auth: { persistSession: false }, global: { headers: { Authorization: auth } } })
  const check = await asCaller.rpc('admin_record_account_action', { p_action: 'check', p_email: email })
  if (check.error) return reply({ error: 'Admins only' }, 403)

  const site = siteFor(body.site)
  const name = String(body.full_name ?? '').trim().slice(0, 120)
  let link: string | null = null
  let error: string | null = null
  if (action === 'password_email') {
    const r = await anon().auth.resetPasswordForEmail(email, { redirectTo: `${site}/reset-password` }); error = r.error?.message ?? null
  } else if (action === 'password_link') {
    const r = await service.auth.admin.generateLink({ type: 'recovery', email, options: { redirectTo: `${site}/reset-password` } })
    error = r.error?.message ?? null; link = r.data?.properties?.action_link ?? null
  } else if (action === 'confirmation_email') {
    const r = await anon().auth.resend({ type: 'signup', email, options: { emailRedirectTo: `${site}/start` } }); error = r.error?.message ?? null
  } else if (action === 'account_invited') {
    const r = await service.auth.admin.inviteUserByEmail(email, { data: name ? { full_name: name } : {}, redirectTo: `${site}/reset-password` }); error = r.error?.message ?? null
  } else {
    const r = await service.auth.admin.generateLink({ type: 'invite', email, options: { data: name ? { full_name: name } : {}, redirectTo: `${site}/reset-password` } })
    error = r.error?.message ?? null; link = r.data?.properties?.action_link ?? null
  }
  if (error) return reply({ error: friendly(error) }, 400)
  await asCaller.rpc('admin_record_account_action', { p_action: action, p_email: email, p_user: body.user_id ?? null, p_detail: link ? 'link shown to the team' : 'email sent' })
  return reply({ ok: true, link })
})
