'use client'

import Link from 'next/link'
import { usePathname } from 'next/navigation'
import { useState } from 'react'
import {
  LayoutDashboard, Video, RadioTower, Thermometer, TrendingUp, Megaphone,
  Network, FileText, Settings, LogOut, Menu, X, Bell,
} from 'lucide-react'
import { cn } from '@/lib/utils'
import { AdnocLogo } from '@/components/wm/adnoc-logo'
import { useWm } from '@/lib/wm/context'
import { scopePath, type Features, type OptionKey } from '@/lib/wm/config'
import { logoutWmUser } from '@/lib/actions/wm-auth'
import { ModeSwitch, OptionTag, Timeline } from './ui'
import { PageInfoButton } from './page-info'
import { StatusBand } from './status-band'

export interface NavItem { href: string; label: string; icon: typeof LayoutDashboard; option?: OptionKey; additional?: boolean }

/** sidebar of the edition; hrefs are scope paths, mapped with href() from useWm() */
export function navFor(f: Features): NavItem[] {
  return [
    { href: '/wm',              label: 'Command Center',  icon: LayoutDashboard },
    f.journeys
      ? { href: '/wm/journeys', label: 'Journeys & CCTV', icon: Video, additional: true }
      : { href: '/wm/journeys', label: 'CCTV', icon: Video, option: 'cctv' },
    { href: '/wm/stations',     label: 'Weather Stations', icon: RadioTower },
    { href: '/wm/twl',          label: 'Heat Stress (TWL)', icon: Thermometer },
    ...(f.predictive ? [{ href: '/wm/forecast', label: 'Predictive & AI', icon: TrendingUp, additional: true }] : []),
    { href: '/wm/alerts',       label: 'Alerts & PAGA', icon: Megaphone },
    { href: '/wm/integrations', label: 'Integrations',    icon: Network },
    { href: '/wm/reports',      label: 'Reports',         icon: FileText },
    { href: '/wm/settings',     label: 'Settings',        icon: Settings },
  ]
}

/** nav item matching the browser path (works on /wm, /wm/full and the wm. host) */
export function activeNav(items: NavItem[], pathname: string): NavItem | undefined {
  const p = scopePath(pathname)
  return items.find(n => (n.href === '/wm' ? p === '/wm' : p.startsWith(n.href)))
}

function NavLinks({ onNavigate }: { onNavigate?: () => void }) {
  const pathname = usePathname()
  const { snapshot, features, href } = useWm()
  const critical = snapshot?.alerts.filter(a => a.severity === 'critical').length ?? 0
  const items = navFor(features)
  const current = activeNav(items, pathname)
  return (
    <nav className="flex flex-col gap-1 px-3">
      {items.map(item => {
        const active = current?.href === item.href
        return (
          <Link key={item.href} href={href(item.href)} onClick={onNavigate}
            className={cn('flex items-center gap-3 px-3 py-2.5 rounded-xl text-[13px] font-medium transition-colors',
              active ? 'bg-[#00D15A] text-[#0C2A1F]' : 'text-white/70 hover:text-white hover:bg-white/5')}>
            <item.icon className="w-4 h-4 shrink-0" />
            <span className="truncate">{item.label}</span>
            {item.option && <OptionTag k={item.option} short dark={!active} className="ml-auto" />}
            {item.additional && <span title="Additional module: not in the proposed scope" className={cn('ml-auto w-2 h-2 rounded-full shrink-0', active ? 'bg-[#0C2A1F]' : 'bg-sky-400')} />}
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
    <div className="flex items-center gap-3 px-5 h-16">
      <AdnocLogo className="h-11 w-auto shrink-0 text-white" />
      <span className="w-px h-8 bg-white/15" aria-hidden />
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
  const { snapshot, features, href, edition } = useWm()
  const title = activeNav(navFor(features), pathname)?.label ?? 'Command Center'
  const alertCount = snapshot?.alerts.filter(a => a.severity !== 'info').length ?? 0
  const fullBleed = scopePath(pathname) === '/wm'

  return (
    <div className="min-h-screen bg-[#F4F7F5] flex">
      {/* Sidebar */}
      <aside className="hidden lg:flex flex-col w-60 shrink-0 bg-[#0C2A1F] sticky top-0 h-screen">
        <Brand />
        {edition === 'full' && (
          <div className="mx-4 mb-1 rounded-xl bg-white/[0.06] ring-1 ring-white/10 px-3 py-2">
            <p className="text-[10px] font-bold uppercase tracking-wider text-sky-300">Full platform</p>
            <p className="text-[11px] text-white/60 leading-snug">All modules. <span className="inline-block w-1.5 h-1.5 rounded-full bg-sky-400 align-middle" /> = outside the proposed scope.</p>
            <Link href="/wm" className="text-[11px] font-semibold text-[#00D15A] hover:underline">Proposed scope →</Link>
          </div>
        )}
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
            <PageInfoButton />
            <div className="hidden md:block"><ModeSwitch /></div>
            <div className="flex-1" />
            <Link href={href('/wm/alerts')} className="relative w-9 h-9 rounded-xl hover:bg-slate-100 flex items-center justify-center" aria-label="Alerts">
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

        <main className={cn('flex-1', fullBleed ? '' : 'p-4 lg:p-6')}>
          {!fullBleed && <StatusBand />}
          {children}
        </main>
      </div>
    </div>
  )
}
