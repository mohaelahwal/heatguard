'use client'

import Link from 'next/link'
import { usePathname } from 'next/navigation'
import { useState } from 'react'
import {
  LayoutDashboard, Video, RadioTower, Thermometer, TrendingUp, Megaphone,
  Network, FileText, Settings, LogOut, Menu, X, Bell, TriangleAlert,
} from 'lucide-react'
import { cn } from '@/lib/utils'
import { HeatGuardLogo } from '@/components/HeatGuardLogo'
import { useWm, MODE_LABEL } from '@/lib/wm/context'
import { logoutWmUser } from '@/lib/actions/wm-auth'
import { ModeSwitch, Timeline } from './ui'

export const NAV = [
  { href: '/wm',              label: 'Command Center',  icon: LayoutDashboard },
  { href: '/wm/journeys',     label: 'Journeys & CCTV', icon: Video },
  { href: '/wm/stations',     label: 'Weather Stations', icon: RadioTower },
  { href: '/wm/twl',          label: 'Heat Stress (TWL)', icon: Thermometer },
  { href: '/wm/forecast',     label: 'Predictive & AI', icon: TrendingUp },
  { href: '/wm/alerts',       label: 'Alerts & PAGA', icon: Megaphone },
  { href: '/wm/integrations', label: 'Integrations',    icon: Network },
  { href: '/wm/reports',      label: 'Reports',         icon: FileText },
  { href: '/wm/settings',     label: 'Settings',        icon: Settings },
]

function NavLinks({ onNavigate }: { onNavigate?: () => void }) {
  const pathname = usePathname()
  const { snapshot } = useWm()
  const critical = snapshot?.alerts.filter(a => a.severity === 'critical').length ?? 0
  return (
    <nav className="flex flex-col gap-1 px-3">
      {NAV.map(item => {
        const active = item.href === '/wm' ? pathname === '/wm' || pathname === '/' : pathname.startsWith(item.href)
        return (
          <Link key={item.href} href={item.href} onClick={onNavigate}
            className={cn('flex items-center gap-3 px-3 py-2.5 rounded-xl text-[13px] font-medium transition-colors',
              active ? 'bg-[#00D15A] text-[#0C2A1F]' : 'text-white/70 hover:text-white hover:bg-white/5')}>
            <item.icon className="w-4 h-4 shrink-0" />
            <span className="truncate">{item.label}</span>
            {item.href === '/wm/alerts' && critical > 0 && (
              <span className="ml-auto text-[10px] font-bold bg-red-500 text-white rounded-full px-1.5 py-0.5">{critical}</span>
            )}
          </Link>
        )
      })}
    </nav>
  )
}

function Brand() {
  return (
    <div className="flex items-center gap-2.5 px-5 h-16">
      <HeatGuardLogo className="w-8 h-8" />
      <div className="leading-tight">
        <p className="text-white font-bold text-[14px]">HeatGuard</p>
        <p className="text-[#00D15A] text-[10px] font-semibold tracking-wide uppercase">Weather Monitoring</p>
      </div>
    </div>
  )
}

export function WmShell({ children, email }: { children: React.ReactNode; email: string | null }) {
  const [open, setOpen] = useState(false)
  const pathname = usePathname()
  const { snapshot, mode, liveError } = useWm()
  const title = NAV.find(n => (n.href === '/wm' ? pathname === '/wm' || pathname === '/' : pathname.startsWith(n.href)))?.label ?? 'Command Center'
  const alertCount = snapshot?.alerts.filter(a => a.severity !== 'info').length ?? 0
  const fullBleed = pathname === '/wm' || pathname === '/'

  return (
    <div className="min-h-screen bg-[#F4F7F5] flex">
      {/* Sidebar */}
      <aside className="hidden lg:flex flex-col w-60 shrink-0 bg-[#0C2A1F] sticky top-0 h-screen">
        <Brand />
        <div className="flex-1 overflow-y-auto py-2"><NavLinks /></div>
        <div className="p-4 border-t border-white/10">
          <p className="text-[10px] text-white/40 uppercase tracking-wider">Site</p>
          <p className="text-[12px] text-white font-semibold">Desert Gas Plant</p>
          <p className="text-[11px] text-white/50">Al Dhafra · Abu Dhabi</p>
        </div>
      </aside>

      {/* Mobile drawer */}
      {open && (
        <div className="lg:hidden fixed inset-0 z-50 flex">
          <div className="w-64 bg-[#0C2A1F] h-full overflow-y-auto">
            <div className="flex items-center justify-between pr-3"><Brand />
              <button onClick={() => setOpen(false)} className="text-white/70" aria-label="Close menu"><X className="w-5 h-5" /></button>
            </div>
            <NavLinks onNavigate={() => setOpen(false)} />
          </div>
          <button className="flex-1 bg-black/40" aria-label="Close menu" onClick={() => setOpen(false)} />
        </div>
      )}

      <div className="flex-1 min-w-0 flex flex-col">
        {/* Top bar */}
        <header className="sticky top-0 z-40 bg-white/90 backdrop-blur border-b border-slate-100">
          <div className="flex items-center gap-3 px-4 lg:px-6 h-14">
            <button className="lg:hidden text-gray-600" onClick={() => setOpen(true)} aria-label="Open menu"><Menu className="w-5 h-5" /></button>
            <h1 className="text-[15px] font-bold text-gray-900 truncate">{title}</h1>
            <div className="hidden md:block"><ModeSwitch /></div>
            <div className="flex-1" />
            {mode !== 'live' && (
              <span className="hidden xl:inline-flex items-center gap-1.5 text-[11px] font-semibold text-amber-700 bg-amber-50 ring-1 ring-amber-200 rounded-full px-2.5 py-1">
                <TriangleAlert className="w-3.5 h-3.5" /> SIMULATION — {MODE_LABEL[mode].replace('Scenario · ', '')}
              </span>
            )}
            {liveError && mode === 'live' && (
              <span className="hidden md:inline text-[11px] text-red-600">Live data unavailable — showing fallback</span>
            )}
            <Link href="/wm/alerts" className="relative w-9 h-9 rounded-xl hover:bg-slate-100 flex items-center justify-center" aria-label="Alerts">
              <Bell className="w-4.5 h-4.5 text-gray-600" />
              {alertCount > 0 && <span className="absolute top-1 right-1 min-w-4 h-4 px-1 rounded-full bg-red-500 text-white text-[9px] font-bold flex items-center justify-center">{alertCount}</span>}
            </Link>
            <div className="hidden sm:flex items-center gap-2 pl-2 border-l border-slate-100">
              <div className="w-8 h-8 rounded-full bg-[#0C2A1F] text-[#00D15A] text-[11px] font-bold flex items-center justify-center">
                {(email ?? 'U').slice(0, 2).toUpperCase()}
              </div>
              <form action={logoutWmUser}>
                <button className="w-9 h-9 rounded-xl hover:bg-slate-100 flex items-center justify-center" aria-label="Sign out" title="Sign out">
                  <LogOut className="w-4 h-4 text-gray-500" />
                </button>
              </form>
            </div>
          </div>
          {!fullBleed && (
            <div className="px-4 lg:px-6 pb-2.5 flex items-center gap-3">
              <div className="md:hidden"><ModeSwitch /></div>
              <div className="flex-1 max-w-3xl"><Timeline compact /></div>
            </div>
          )}
        </header>

        <main className={cn('flex-1', fullBleed ? '' : 'p-4 lg:p-6')}>{children}</main>
      </div>
    </div>
  )
}
