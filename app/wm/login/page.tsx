'use client'

import { useFormState, useFormStatus } from 'react-dom'
import { CloudFog, Eye, Thermometer, Megaphone, Loader2, Lock } from 'lucide-react'
import { AdnocLogo } from '@/components/wm/adnoc-logo'
import { loginWmUser, type WmLoginState } from '@/lib/actions/wm-auth'

function Submit() {
  const { pending } = useFormStatus()
  return (
    <button type="submit" disabled={pending}
      className="w-full h-11 rounded-xl bg-[#00D15A] text-[#0C2A1F] font-bold text-[14px] hover:brightness-105 disabled:opacity-60 flex items-center justify-center gap-2">
      {pending ? <><Loader2 className="w-4 h-4 animate-spin" /> Signing in…</> : 'Sign in'}
    </button>
  )
}

export default function WmLoginPage() {
  const [state, action] = useFormState<WmLoginState, FormData>(loginWmUser, { error: '' })

  return (
    <div className="min-h-screen grid lg:grid-cols-[1.1fr_1fr] bg-white">
      {/* Brand panel */}
      <div className="relative hidden lg:flex flex-col justify-between overflow-hidden bg-[#0C2A1F] p-12 text-white">
        <div className="absolute inset-0 opacity-60 wm-dust" aria-hidden />
        <div className="absolute -bottom-40 -left-40 w-[640px] h-[640px] rounded-full bg-[#00D15A]/10 blur-3xl" aria-hidden />
        <div className="relative flex items-center gap-4">
          <AdnocLogo className="h-16 w-auto shrink-0 text-white" />
          <span className="w-px h-11 bg-white/15" aria-hidden />
          <div>
            <p className="font-bold text-lg leading-tight">HeatGuard</p>
            <p className="text-[#00D15A] text-[11px] font-semibold uppercase tracking-[0.2em]">Weather Monitoring</p>
          </div>
        </div>
        <div className="relative max-w-md">
          <h1 className="text-4xl font-bold leading-tight">See the storm before your crews do.</h1>
          <p className="mt-4 text-white/70 text-[15px] leading-relaxed">
            Station network, Thermal Work Limit, visibility-based journey control, CCTV and an AI operator assistant — in one command center for desert operations.
          </p>
          <ul className="mt-8 space-y-3 text-[13px] text-white/80">
            {[
              [Eye, 'Journey GO / CAUTION / STOP from live visibility'],
              [Thermometer, 'TWL heat-stress zones across every station'],
              [CloudFog, 'Dust-storm tracking with a forecast timeline'],
              [Megaphone, 'PAGA announcements in English & Arabic'],
            ].map(([Icon, text]) => {
              const I = Icon as React.ElementType
              return <li key={text as string} className="flex items-center gap-3"><span className="w-8 h-8 rounded-lg bg-white/10 flex items-center justify-center"><I className="w-4 h-4 text-[#00D15A]" /></span>{text as string}</li>
            })}
          </ul>
        </div>
        <p className="relative text-[11px] text-white/40">Al Dhafra Region · Abu Dhabi, UAE</p>
      </div>

      {/* Form */}
      <div className="flex items-center justify-center p-6">
        <div className="w-full max-w-sm">
          <div className="lg:hidden flex items-center gap-3 mb-8">
            <AdnocLogo className="h-14 w-auto shrink-0 text-[#0C2A1F]" />
            <span className="w-px h-10 bg-slate-200" aria-hidden />
            <div>
              <p className="font-bold leading-tight">HeatGuard</p>
              <p className="text-[#00A847] text-[10px] font-semibold uppercase tracking-[0.2em]">Weather Monitoring</p>
            </div>
          </div>
          <h2 className="text-2xl font-bold text-gray-900">Sign in</h2>
          <p className="text-[13px] text-gray-500 mt-1 mb-8">Heatguard Weather Monitoring — authorised personnel only.</p>

          <form action={action} className="space-y-4">
            <div>
              <label htmlFor="email" className="text-[12px] font-semibold text-gray-700">Email</label>
              <input id="email" name="email" type="email" autoComplete="email" required
                className="mt-1.5 w-full h-11 rounded-xl border border-gray-200 px-3.5 text-[14px] outline-none focus:border-[#00D15A] focus:ring-2 focus:ring-[#00D15A]/20" />
            </div>
            <div>
              <label htmlFor="password" className="text-[12px] font-semibold text-gray-700">Password</label>
              <input id="password" name="password" type="password" autoComplete="current-password" required
                className="mt-1.5 w-full h-11 rounded-xl border border-gray-200 px-3.5 text-[14px] outline-none focus:border-[#00D15A] focus:ring-2 focus:ring-[#00D15A]/20" />
            </div>
            {state.error && <p className="text-[13px] text-red-600 bg-red-50 rounded-lg px-3 py-2" role="alert">{state.error}</p>}
            <Submit />
          </form>
          <p className="mt-6 flex items-center gap-1.5 text-[11px] text-gray-400"><Lock className="w-3 h-3" /> Separate access from the HeatGuard dashboard. Sessions expire after 12 hours.</p>
        </div>
      </div>
    </div>
  )
}
