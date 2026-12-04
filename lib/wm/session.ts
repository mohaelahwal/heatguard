/* Signed session cookie for Heatguard Weather Monitoring.
   Format: base64url(JSON payload) + "." + base64url(HMAC-SHA256).
   Uses Web Crypto so it works in both the Edge middleware and Node. */

export const WM_COOKIE = 'wm_session'
export const WM_SESSION_HOURS = 12

export interface WmSession { email: string; exp: number }

function secret(): string | null {
  return process.env.WM_SESSION_SECRET || process.env.SUPABASE_SERVICE_ROLE_KEY || null
}

const enc = new TextEncoder()

function b64url(bytes: Uint8Array): string {
  let s = ''
  bytes.forEach(b => { s += String.fromCharCode(b) })
  return btoa(s).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '')
}

function fromB64url(s: string): Uint8Array {
  const pad = s.replace(/-/g, '+').replace(/_/g, '/') + '==='.slice((s.length + 3) % 4)
  const bin = atob(pad)
  return Uint8Array.from(bin, c => c.charCodeAt(0))
}

async function hmac(data: string, key: string): Promise<Uint8Array> {
  const k = await crypto.subtle.importKey('raw', enc.encode(key), { name: 'HMAC', hash: 'SHA-256' }, false, ['sign'])
  return new Uint8Array(await crypto.subtle.sign('HMAC', k, enc.encode(data)))
}

export async function signSession(email: string): Promise<string | null> {
  const key = secret()
  if (!key) return null
  const payload = b64url(enc.encode(JSON.stringify({ email, exp: Date.now() + WM_SESSION_HOURS * 3600e3 })))
  return `${payload}.${b64url(await hmac(payload, key))}`
}

export async function verifySession(token: string | undefined): Promise<WmSession | null> {
  const key = secret()
  if (!key || !token) return null
  const [payload, sig] = token.split('.')
  if (!payload || !sig) return null
  const expected = b64url(await hmac(payload, key))
  // constant-time compare
  if (expected.length !== sig.length) return null
  let diff = 0
  for (let i = 0; i < sig.length; i++) diff |= expected.charCodeAt(i) ^ sig.charCodeAt(i)
  if (diff !== 0) return null
  try {
    const data = JSON.parse(new TextDecoder().decode(fromB64url(payload))) as WmSession
    return data.exp > Date.now() ? data : null
  } catch {
    return null
  }
}
