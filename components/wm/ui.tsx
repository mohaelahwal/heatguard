'use client'

import { Pause, Play } from 'lucide-react'
import { cn } from '@/lib/utils'
import { DEFAULT_ZONE_CONTROLS, OPTIONS, type Features, type OptionKey, type TwlZone } from '@/lib/wm/config'
import type { Decision, Severity } from '@/lib/wm/snapshot'
import { useWm, MODE_LABEL } from '@/lib/wm/context'
import type { Mode } from '@/lib/wm/snapshot'

export const BRAND = '#00D15A'
export const DARK = '#0C2A1F'

export const DECISION_STYLE: Record<Decision, { label: string; pill: string; dot: string; hex: string }> = {
  go:      { label: 'GO',      pill: 'bg-emerald-50 text-emerald-700 ring-emerald-200', dot: 'bg-[#00D15A]', hex: '#00D15A' },
  caution: { label: 'CAUTION', pill: 'bg-amber-50 text-amber-700 ring-amber-200',       dot: 'bg-amber-500',  hex: '#F59E0B' },
  stop:    { label: 'STOP',    pill: 'bg-red-50 text-red-700 ring-red-200',             dot: 'bg-red-500',    hex: '#EF4444' },
}

/** legend for the timeline strip: journey decision, or the worst TWL zone when journeys are out of scope */
export function stripLabel(f: Features): Record<Decision, string> {
  return f.journeys
    ? { go: 'GO', caution: 'CAUTION', stop: 'STOP' }
    : { go: 'Unrestricted / Acclim.', caution: 'Buffer', stop: 'Withdrawal' }
}

/** small tag for an optional item (priced separately): "Option O-1 · 10 days" */
export function OptionTag({ k, dark = false, short = false, className }: { k: OptionKey; dark?: boolean; short?: boolean; className?: string }) {
  const o = OPTIONS[k]
  return (
    <span title={`${o.name}: optional item ${o.code}, ${o.days} days`}
      className={cn('inline-flex items-center shrink-0 rounded-full px-1.5 py-0.5 text-[9px] font-bold uppercase tracking-wide whitespace-nowrap',
        dark ? 'bg-amber-400/20 text-amber-300' : 'bg-amber-100 text-amber-800', className)}>
      {short ? 'Option' : `Option ${o.code}`}
    </span>
  )
}

/** small tag for a module outside the proposed scope (full platform only) */
export function AdditionalTag({ dark = false, className }: { dark?: boolean; className?: string }) {
  return (
    <span title="Additional module: not in the proposed scope"
      className={cn('inline-flex items-center shrink-0 rounded-full px-1.5 py-0.5 text-[9px] font-bold uppercase tracking-wide whitespace-nowrap',
        dark ? 'bg-sky-400/20 text-sky-300' : 'bg-sky-100 text-sky-800', className)}>
      Additional
    </span>
  )
}

export const SEVERITY_STYLE: Record<Severity, { pill: string; bar: string }> = {
  critical: { pill: 'bg-red-50 text-red-700 ring-red-200',       bar: 'bg-red-500' },
  warning:  { pill: 'bg-amber-50 text-amber-700 ring-amber-200', bar: 'bg-amber-500' },
  info:     { pill: 'bg-sky-50 text-sky-700 ring-sky-200',       bar: 'bg-sky-500' },
}

/** `mint` highlights a page's key module with a light HeatGuard-green surface and accent bar */
export function Card({ className, children, title, subtitle, action, tone = 'white' }: {
  className?: string; children: React.ReactNode; title?: React.ReactNode; subtitle?: React.ReactNode; action?: React.ReactNode
  tone?: 'white' | 'mint'
}) {
  const mint = tone === 'mint'
  return (
    <section className={cn('relative rounded-3xl border shadow-sm p-5 overflow-hidden',
      mint ? 'bg-gradient-to-br from-[#E6FAEF] via-[#F2FDF6] to-white border-[#BFEFD3]' : 'bg-white border-slate-100', className)}>
      {mint && <span className="absolute inset-x-0 top-0 h-1 bg-gradient-to-r from-[#00D15A] via-[#00B84F] to-[#0C2A1F]" />}
      {(title || action) && (
        <header className="flex items-start justify-between gap-3 mb-4">
          <div className="min-w-0">
            {title && <h3 className={cn('text-sm font-bold', mint ? 'text-[#0C2A1F]' : 'text-gray-900')}>{title}</h3>}
            {subtitle && <p className={cn('text-[11px] mt-0.5', mint ? 'text-[#2F6B4F]/70' : 'text-gray-400')}>{subtitle}</p>}
          </div>
          {action}
        </header>
      )}
      {children}
    </section>
  )
}

export function DecisionPill({ d, className }: { d: Decision; className?: string }) {
  const s = DECISION_STYLE[d]
  return <span className={cn('inline-flex items-center gap-1 text-[10px] font-bold px-2 py-0.5 rounded-full ring-1', s.pill, className)}>
    <span className={cn('w-1.5 h-1.5 rounded-full', s.dot)} />{s.label}
  </span>
}

export function ZonePill({ zone, className }: { zone: TwlZone; className?: string }) {
  const z = DEFAULT_ZONE_CONTROLS[zone]
  return <span className={cn('inline-flex items-center gap-1 text-[10px] font-bold px-2 py-0.5 rounded-full', className)}
    style={{ background: `${z.color}1A`, color: zone === 'acclimatisation' ? '#A16207' : z.color }}>
    <span className="w-1.5 h-1.5 rounded-full" style={{ background: z.color }} />{z.label}
  </span>
}

export function SeverityPill({ s }: { s: Severity }) {
  return <span className={cn('text-[10px] font-bold uppercase px-2 py-0.5 rounded-full ring-1', SEVERITY_STYLE[s].pill)}>{s}</span>
}

export function Stat({ label, value, unit, tone = 'normal', icon: Icon, sub }: {
  label: string; value: React.ReactNode; unit?: string; tone?: 'normal' | 'good' | 'warn' | 'bad'; icon?: React.ElementType; sub?: React.ReactNode
}) {
  const color = tone === 'bad' ? 'text-red-600' : tone === 'warn' ? 'text-amber-600' : tone === 'good' ? 'text-emerald-600' : 'text-gray-900'
  return (
    <div className="rounded-2xl bg-slate-50 p-3">
      <div className="flex items-center gap-1.5 text-[10px] uppercase tracking-wide font-semibold text-gray-400">
        {Icon && <Icon className="w-3.5 h-3.5" />}{label}
      </div>
      <p className={cn('text-xl font-bold leading-tight mt-1', color)}>
        {value}{unit && <span className="text-[11px] font-medium text-gray-400 ml-1">{unit}</span>}
      </p>
      {sub && <p className="text-[10px] text-gray-400 mt-0.5">{sub}</p>}
    </div>
  )
}

/** "Fri 4 Dec 14:00" from a site-local time string. */
export function timeLabel(t: string): string {
  const [y, m, d] = t.slice(0, 10).split('-').map(Number)
  const date = new Date(Date.UTC(y, m - 1, d))
  return `${date.toLocaleDateString('en-GB', { weekday: 'short', timeZone: 'UTC' })} ${d} ${date.toLocaleDateString('en-GB', { month: 'short', timeZone: 'UTC' })} ${t.slice(11, 16)}`
}

export function ModeSwitch({ dark = false }: { dark?: boolean }) {
  const { mode, setMode, modes } = useWm()
  const all: { id: Mode; label: string }[] = [
    { id: 'live', label: 'Live' },
    { id: 'storm', label: 'Dust storm' },
    { id: 'heat', label: 'Heatwave' },
  ]
  const opts = all.filter(o => modes.includes(o.id))
  return (
    <div className={cn('inline-flex p-0.5 rounded-xl text-[11px] font-semibold', dark ? 'bg-white/10' : 'bg-slate-100')} role="tablist" aria-label="Data mode">
      {opts.map(o => (
        <button key={o.id} role="tab" aria-selected={mode === o.id} onClick={() => setMode(o.id)}
          className={cn('px-2.5 py-1 rounded-lg transition-colors',
            mode === o.id
              ? (o.id === 'live' ? 'bg-[#00D15A] text-white' : 'bg-amber-500 text-white')
              : dark ? 'text-white/70 hover:text-white' : 'text-gray-500 hover:text-gray-800')}>
          {o.id === 'live' && <span className="inline-block w-1.5 h-1.5 rounded-full bg-current mr-1 align-middle animate-pulse" />}
          {o.label}
        </button>
      ))}
    </div>
  )
}

/** 24-hour windows starting now: "Today" holds the full storm pass, then one window per following day (max 7) */
export function useDays() {
  const { strip } = useWm()
  const days: { date: string; from: number; to: number }[] = []
  for (let i = 0; i < strip.length && days.length < 7; i += 24) {
    days.push({ date: strip[i].snap.time.slice(0, 10), from: i, to: Math.min(strip.length - 1, i + 23) })
  }
  return days
}

function dayLabel(date: string) {
  const [y, m, d] = date.split('-').map(Number)
  return `${new Date(Date.UTC(y, m - 1, d)).toLocaleDateString('en-GB', { weekday: 'short', timeZone: 'UTC' })} ${d}`
}

export function DaySelector({ dark = false }: { dark?: boolean }) {
  const { hour, setHour, setPlaying, mode } = useWm()
  const days = useDays()
  if (days.length < 2) return null
  const cur = days.findIndex(d => hour >= d.from && hour <= d.to)
  return (
    <div className="flex items-center gap-1 overflow-x-auto no-scrollbar" role="tablist" aria-label="Day">
      {days.map((d, i) => {
        const active = i === cur
        // keep the same offset within the window when switching days
        const target = Math.min(d.to, d.from + (hour - (days[cur]?.from ?? 0)))
        return (
          <button key={d.date} role="tab" aria-selected={active} onClick={() => { setPlaying(false); setHour(target) }}
            className={cn('shrink-0 px-2.5 py-1 rounded-lg text-[10.5px] font-semibold transition-colors',
              active ? (dark ? 'bg-[#00D15A] text-[#0C2A1F]' : 'bg-[#0C2A1F] text-white')
                : dark ? 'bg-white/10 text-white/70 hover:text-white' : 'bg-slate-100 text-gray-500 hover:text-gray-800')}>
            {i === 0 && mode !== 'heat' ? 'Today' : dayLabel(d.date)}
          </button>
        )
      })}
    </div>
  )
}

export function Timeline({ dark = false, compact = false }: { dark?: boolean; compact?: boolean }) {
  const { hour, setHour, playing, setPlaying, snapshot, mode, strip, nowHour, features } = useWm()
  const rel = mode === 'live' ? hour - nowHour : null
  const days = useDays()
  const day = days.find(d => hour >= d.from && hour <= d.to) ?? { from: 0, to: Math.max(0, strip.length - 1) }
  return (
    <div className={cn('w-full', dark ? 'text-white' : 'text-gray-800')}>
      <div className={cn('mb-1.5', compact && 'mb-1')}><DaySelector dark={dark} /></div>
      <div className="flex items-center gap-3 w-full">
        <button onClick={() => setPlaying(!playing)} aria-label={playing ? 'Pause' : 'Play'}
          className={cn('w-8 h-8 shrink-0 rounded-full flex items-center justify-center', dark ? 'bg-[#00D15A] text-[#0C2A1F]' : 'bg-[#0C2A1F] text-white')}>
          {playing ? <Pause className="w-3.5 h-3.5" /> : <Play className="w-3.5 h-3.5 ml-0.5" />}
        </button>
        <div className="flex-1 min-w-0">
          {!compact && (
            <div className="flex h-2 gap-[1px] mb-1 rounded overflow-hidden" aria-hidden>
              {strip.slice(day.from, day.to + 1).map((s, j) => (
                <span key={j} className="flex-1" title={`${timeLabel(s.snap.time)} · ${features.journeys ? 'journeys' : 'worst TWL'} ${stripLabel(features)[s.decision]}`}
                  style={{ background: DECISION_STYLE[s.decision].hex, opacity: day.from + j === hour ? 1 : 0.5 }} />
              ))}
            </div>
          )}
          <input type="range" min={day.from} max={day.to} value={hour} onChange={e => { setPlaying(false); setHour(Number(e.target.value)) }}
            className="w-full accent-[#00D15A]" aria-label="Timeline hour" />
        </div>
        <div className="shrink-0 text-right leading-tight w-36">
          <p className="text-[12px] font-bold tabular-nums">{snapshot ? timeLabel(snapshot.time) : '—'}</p>
          <p className={cn('text-[10px]', dark ? 'text-white/60' : 'text-gray-400')}>
            {rel === null ? MODE_LABEL[mode] : <>{rel === 0 ? 'now' : rel > 0 ? `+${rel} h` : `${-rel} h ago`} · {MODE_LABEL[mode]}</>}
          </p>
        </div>
      </div>
    </div>
  )
}
