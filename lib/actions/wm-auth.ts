'use server'

import { cookies, headers } from 'next/headers'
import { redirect } from 'next/navigation'
import { createClient } from '@/lib/supabase/server'
import { signSession, WM_COOKIE, WM_SESSION_HOURS } from '@/lib/wm/session'

export interface WmLoginState { error: string }

/* Optional allow-list: WM_ALLOWED_EMAILS=a@x.com,b@y.com (Vercel env).
   When unset, any valid HeatGuard (Supabase) account can sign in. */
function allowed(email: string): boolean {
  const list = (process.env.WM_ALLOWED_EMAILS ?? '').split(',').map(e => e.trim().toLowerCase()).filter(Boolean)
  return list.length === 0 || list.includes(email.toLowerCase())
}

function homePath(): string {
  const host = headers().get('host') ?? ''
  return host.startsWith('wm.') ? '/' : '/wm'
}

export async function loginWmUser(_prev: WmLoginState, formData: FormData): Promise<WmLoginState> {
  const email    = String(formData.get('email') ?? '').trim().toLowerCase()
  const password = String(formData.get('password') ?? '')
  if (!email || !password) return { error: 'Enter your email and password.' }

  const supabase = await createClient()
  const { data, error } = await supabase.auth.signInWithPassword({ email, password })
  if (error || !data.user?.email) return { error: 'Invalid email or password.' }
  if (!allowed(data.user.email)) return { error: 'This account does not have access to Weather Monitoring.' }

  const token = await signSession(data.user.email)
  if (!token) return { error: 'Server misconfiguration — WM_SESSION_SECRET is not set.' }

  cookies().set(WM_COOKIE, token, {
    path: '/', httpOnly: true, sameSite: 'lax',
    secure: process.env.NODE_ENV === 'production',
    maxAge: WM_SESSION_HOURS * 3600,
  })
  redirect(homePath())
}

export async function logoutWmUser() {
  cookies().set(WM_COOKIE, '', { path: '/', maxAge: 0 })
  const host = headers().get('host') ?? ''
  redirect(host.startsWith('wm.') ? '/login' : '/wm/login')
}
