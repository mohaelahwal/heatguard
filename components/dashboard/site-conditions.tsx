'use client'

import {
  Construction, HardHat, Truck, Sun, ShieldAlert,
  Wind, Eye, CloudRain, CloudLightning, Loader2, ArrowUp,
} from 'lucide-react'
import { cn } from '@/lib/utils'
import { useSiteWeather } from '@/lib/weather/use-site-weather'
import { assessActivities, hazardWindows, hourlyWorst, isThunderstorm, THRESHOLDS as T, type ActivityKey, type Status } from '@/lib/weather/assess'
import { compass, hourLabel } from '@/lib/weather/open-meteo'
import { SITES, DEFAULT_SITE_ID } from '@/lib/weather/sites'
import { WeatherSourceNote } from '@/lib/weather/source-note'

export const STATUS_STYLE: Record<Status, { pill: string; bar: string; text: string; label: string }> = {
  go:      { pill: 'bg-emerald-50 text-emerald-700', bar: 'bg-[#00D15A]', text: 'text-emerald-700', label: 'GO' },
  caution: { pill: 'bg-amber-50 text-amber-700',     bar: 'bg-[#F59E0B]', text: 'text-amber-700',   label: 'CAUTION' },
  stop:    { pill: 'bg-red-50 text-red-700',         bar: 'bg-[#EF4444]', text: 'text-red-700',     label: 'STOP' },
}

const ACTIVITY_ICON: Record<ActivityKey, React.ElementType> = {
  crane:       Construction,
  height:      HardHat,
  vehicles:    Truck,
  outdoor:     Sun,
  respiratory: ShieldAlert,
}

function Kpi({ icon: Icon, label, value, unit, tone = 'normal', children }: {
  icon: React.ElementType
  label: string
  value: string
  unit?: string
  tone?: 'normal' | 'warn' | 'bad'
  children?: React.ReactNode
}) {
  return (
    <div className={cn(
      'rounded-2xl p-2.5 text-center',
      tone === 'bad' ? 'bg-red-50' : tone === 'warn' ? 'bg-amber-50' : 'bg-slate-50',
    )}>
      <div className="flex items-center justify-center gap-1 mb-1">
        <Icon className={cn('w-3.5 h-3.5', tone === 'bad' ? 'text-red-500' : tone === 'warn' ? 'text-amber-500' : 'text-gray-400')} />
        <span className="text-[9px] text-gray-400 uppercase tracking-wide font-semibold">{label}</span>
      </div>
      <p className={cn('text-base font-bold leading-none', tone === 'bad' ? 'text-red-600' : tone === 'warn' ? 'text-amber-600' : 'text-gray-900')}>
        {value}
        {unit && <span className="text-[9px] font-medium text-gray-400 ml-0.5">{unit}</span>}
      </p>
      {children}
    </div>
  )
}

export function SiteConditions({ siteId = DEFAULT_SITE_ID }: { siteId?: string }) {
  const { data, error, loading } = useSiteWeather(siteId)
  const site = SITES[siteId] ?? SITES[DEFAULT_SITE_ID]

  if (loading && !data) {
    return (
      <div className="flex items-center justify-center py-16 text-gray-400 gap-2 text-xs">
        <Loader2 className="w-4 h-4 animate-spin" /> Loading site conditions…
      </div>
    )
  }
  if (!data) {
    return (
      <div className="py-12 text-center text-xs text-gray-400">
        Weather data unavailable{error ? ` — ${error}` : ''}.
      </div>
    )
  }

  const c = data.current
  const activities = assessActivities(c)
  const timeline   = hourlyWorst(data.hourly)
  const windows    = hazardWindows(data.hourly).slice(0, 3)
  const storm      = isThunderstorm(c.weatherCode)
  const visKm      = c.visibilityM == null ? null : c.visibilityM / 1000

  return (
    <div className="flex flex-col gap-4">
      <p className="text-[10px] text-gray-400 -mt-2">
        {site.name} · updated {hourLabel(c.time)} site time
      </p>

      {/* Go / hold board */}
      <div className="space-y-1.5">
        {activities.map(a => {
          const Icon = ACTIVITY_ICON[a.key]
          const s = STATUS_STYLE[a.status]
          return (
            <div key={a.key} className="flex items-center gap-2.5 px-3 py-2 rounded-xl bg-white ring-1 ring-slate-100">
              <Icon className={cn('w-4 h-4 shrink-0', s.text)} />
              <div className="flex-1 min-w-0">
                <p className="text-xs font-semibold text-gray-900 leading-tight">{a.label}</p>
                <p className="text-[10px] text-gray-400 truncate" title={a.reason}>{a.reason}</p>
              </div>
              <span className={cn('text-[10px] font-bold px-2 py-0.5 rounded-full shrink-0', s.pill)}>{s.label}</span>
            </div>
          )
        })}
      </div>

      {/* KPI strip */}
      <div className="grid grid-cols-3 gap-2">
        <Kpi icon={Wind} label="Wind" value={String(Math.round(c.windKmh))} unit="km/h">
          <p className="text-[9px] text-gray-400 mt-1 flex items-center justify-center gap-0.5">
            <ArrowUp className="w-2.5 h-2.5" style={{ transform: `rotate(${c.windDir + 180}deg)` }} />
            from {compass(c.windDir)}
          </p>
        </Kpi>
        <Kpi icon={Wind} label="Gusts" value={String(Math.round(c.gustKmh))} unit="km/h"
          tone={c.gustKmh >= T.crane.gustStop ? 'bad' : c.gustKmh >= T.crane.gustCaution ? 'warn' : 'normal'} />
        <Kpi icon={Eye} label="Visibility" value={visKm == null ? '—' : visKm >= 10 ? '10+' : visKm.toFixed(1)} unit="km"
          tone={c.visibilityM != null && c.visibilityM < T.visibility.stop ? 'bad' : c.visibilityM != null && c.visibilityM < T.visibility.caution ? 'warn' : 'normal'} />
        <Kpi icon={ShieldAlert} label="PM10" value={c.pm10 == null ? '—' : String(Math.round(c.pm10))} unit="µg/m³"
          tone={(c.pm10 ?? 0) >= T.pm10.stop ? 'bad' : (c.pm10 ?? 0) >= T.pm10.caution ? 'warn' : 'normal'} />
        <Kpi icon={Sun} label="UV" value={String(Math.round(c.uv))}
          tone={c.uv >= T.uvCaution ? 'warn' : 'normal'} />
        <Kpi icon={storm ? CloudLightning : CloudRain} label={storm ? 'Storm' : 'Rain'}
          value={storm ? 'Yes' : c.precipMm.toFixed(1)} unit={storm ? undefined : 'mm'}
          tone={storm ? 'bad' : c.precipMm >= T.rainCaution ? 'warn' : 'normal'} />
      </div>

      {/* 24h hazard timeline */}
      <div>
        <div className="flex items-center justify-between mb-1.5">
          <p className="text-xs font-semibold text-gray-400 uppercase tracking-wide">Next 24 h</p>
          <div className="flex items-center gap-2 text-[9px] text-gray-400">
            {(['go', 'caution', 'stop'] as Status[]).map(s => (
              <span key={s} className="flex items-center gap-1">
                <span className={cn('w-2 h-2 rounded-sm', STATUS_STYLE[s].bar)} />{STATUS_STYLE[s].label}
              </span>
            ))}
          </div>
        </div>
        <div className="flex gap-[2px] h-6">
          {timeline.map(h => (
            <div
              key={h.time}
              className={cn('flex-1 rounded-[3px] opacity-90 hover:opacity-100', STATUS_STYLE[h.status].bar)}
              title={`${hourLabel(h.time)} — ${h.summary}`}
            />
          ))}
        </div>
        <div className="flex justify-between text-[9px] text-gray-400 mt-1">
          {timeline.filter((_, i) => i % 6 === 0).map(h => <span key={h.time}>{hourLabel(h.time)}</span>)}
        </div>

        <div className="mt-2.5 space-y-1">
          {windows.length === 0 ? (
            <p className="text-[11px] text-emerald-700 font-medium">✓ No weather restrictions expected in the next 24 h</p>
          ) : windows.map(w => (
            <p key={`${w.hazard}-${w.from}`} className={cn('text-[11px] font-medium', STATUS_STYLE[w.status].text)}>
              ⚠ {w.hazard} · {w.from}–{w.to}
            </p>
          ))}
        </div>
      </div>

      <WeatherSourceNote />
    </div>
  )
}
