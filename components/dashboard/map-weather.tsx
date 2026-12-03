'use client'

/* ──────────────────────────────────────────────────────────────────
   Weather layers for the Live Site Map:
   dust / PM10 grid, wind arrows, visibility grid, forecast time slider
   and a compact "site weather" summary for the control panel.
────────────────────────────────────────────────────────────────── */

import { memo, useEffect, useState } from 'react'
import { Marker, Rectangle } from '@react-google-maps/api'
import { Loader2, Pause, Play, ArrowUp } from 'lucide-react'
import { cn } from '@/lib/utils'
import { cached, compass, dayHourLabel, fetchWeatherGrid, hourLabel, type WeatherGrid } from '@/lib/weather/open-meteo'
import { THRESHOLDS as T } from '@/lib/weather/assess'
import { useSiteWeather } from '@/lib/weather/use-site-weather'
import type { Site } from '@/lib/weather/sites'
import { WeatherSourceNote } from '@/lib/weather/source-note'

export type WeatherLayerKey = 'dust' | 'wind' | 'visibility'

/* ── Colour scales ──────────────────────────────────────────────── */

export const PM10_BANDS = [
  { max: 50,       color: '#22C55E', opacity: 0.12, label: '< 50 good' },
  { max: 100,      color: '#EAB308', opacity: 0.28, label: '50–100 moderate' },
  { max: 250,      color: '#F97316', opacity: 0.36, label: '100–250 dusty' },
  { max: 420,      color: '#EF4444', opacity: 0.42, label: '250–420 very dusty' },
  { max: Infinity, color: '#7E22CE', opacity: 0.48, label: '> 420 sandstorm' },
]

export const VIS_BANDS = [
  { max: 1000,     color: '#DC2626', opacity: 0.45, label: '< 1 km' },
  { max: 3000,     color: '#F59E0B', opacity: 0.38, label: '1–3 km' },
  { max: 5000,     color: '#94A3B8', opacity: 0.32, label: '3–5 km' },
  { max: 10000,    color: '#CBD5E1', opacity: 0.22, label: '5–10 km' },
]

function band<B extends { max: number }>(bands: B[], v: number): B | undefined {
  return bands.find(b => v < b.max)
}

function windColor(gust: number) {
  if (gust >= T.crane.gustStop) return '#EF4444'
  if (gust >= T.crane.gustCaution) return '#F59E0B'
  return '#0284C7'
}

/* ── Grid data hook ─────────────────────────────────────────────── */

export function useWeatherGrid(site: Site, enabled: boolean) {
  const [grid,    setGrid]    = useState<WeatherGrid | null>(null)
  const [loading, setLoading] = useState(false)
  const [error,   setError]   = useState<string | null>(null)

  useEffect(() => {
    if (!enabled) return
    let alive = true
    setLoading(true)
    cached(`grid:${site.id}`, () => fetchWeatherGrid(site.lat, site.lng))
      .then(g => { if (alive) { setGrid(g); setError(null) } })
      .catch(e => { if (alive) setError(e instanceof Error ? e.message : String(e)) })
      .finally(() => { if (alive) setLoading(false) })
    return () => { alive = false }
  }, [site.id, site.lat, site.lng, enabled])

  // Drop the previous site's grid immediately on switch
  useEffect(() => { setGrid(null) }, [site.id])

  return { grid, loading, error }
}

/* ── Overlay (memoised: the map page re-renders on every mouse move) ── */

export const WeatherOverlay = memo(function WeatherOverlay({
  grid,
  hourIdx,
  layers,
}: {
  grid: WeatherGrid
  hourIdx: number
  layers: Record<WeatherLayerKey, boolean>
}) {
  const half = grid.step / 2
  return (
    <>
      {(layers.dust || layers.visibility) && grid.cells.map(cell => {
        const h = cell.hours[hourIdx]
        if (!h) return null
        const b = layers.dust
          ? (h.pm10 == null ? undefined : band(PM10_BANDS, h.pm10))
          : (h.visibilityM == null ? undefined : band(VIS_BANDS, h.visibilityM))
        if (!b) return null
        return (
          <Rectangle
            key={`r-${cell.lat}-${cell.lng}`}
            bounds={{ north: cell.lat + half, south: cell.lat - half, east: cell.lng + half, west: cell.lng - half }}
            options={{
              fillColor: b.color,
              fillOpacity: b.opacity,
              strokeColor: b.color,
              strokeOpacity: 0.15,
              strokeWeight: 1,
              clickable: false,
              zIndex: 1,
            }}
          />
        )
      })}

      {layers.wind && grid.cells.map(cell => {
        const h = cell.hours[hourIdx]
        if (!h || h.windDir == null || h.windKmh == null) return null
        const gust = h.gustKmh ?? h.windKmh
        return (
          <Marker
            key={`w-${cell.lat}-${cell.lng}`}
            position={{ lat: cell.lat, lng: cell.lng }}
            clickable={false}
            zIndex={2}
            title={`Wind ${Math.round(h.windKmh)} km/h from ${compass(h.windDir)}, gusts ${Math.round(gust)} km/h`}
            icon={{
              // arrow pointing up; rotated to the direction the wind blows TO
              path: 'M 0 7 L 0 -7 M -4 -2.5 L 0 -7 L 4 -2.5',
              rotation: h.windDir + 180,
              scale: 1 + Math.min(h.windKmh, 60) / 25,
              strokeColor: windColor(gust),
              strokeWeight: 2.5,
              strokeOpacity: 0.9,
            }}
          />
        )
      })}
    </>
  )
})

/* ── Time slider ────────────────────────────────────────────────── */

export function WeatherTimeSlider({
  times,
  hourIdx,
  onChange,
  loading,
  error,
}: {
  times: string[]
  hourIdx: number
  onChange: (i: number) => void
  loading: boolean
  error: string | null
}) {
  const [playing, setPlaying] = useState(false)

  useEffect(() => {
    if (!playing || times.length === 0) return
    const t = setInterval(() => onChange((hourIdx + 1) % times.length), 700)
    return () => clearInterval(t)
  }, [playing, hourIdx, times.length, onChange])

  return (
    <div className="absolute bottom-5 left-4 z-10 w-[min(440px,calc(100%-2rem))] rounded-2xl bg-white/95 backdrop-blur-sm shadow-xl border border-gray-200/80 px-4 py-3">
      {loading && !times.length ? (
        <p className="flex items-center gap-2 text-xs text-gray-500"><Loader2 className="w-3.5 h-3.5 animate-spin" /> Loading regional weather…</p>
      ) : error && !times.length ? (
        <p className="text-xs text-red-600">Weather layers unavailable — {error}</p>
      ) : (
        <>
          <div className="flex items-center justify-between mb-2">
            <div>
              <p className="text-[10px] font-bold text-gray-400 uppercase tracking-widest">Forecast time</p>
              <p className="text-sm font-bold text-gray-900">
                {times[hourIdx] ? dayHourLabel(times[hourIdx]) : '—'}
                <span className="ml-1.5 text-[11px] font-semibold text-gray-400">
                  {hourIdx === 0 ? 'now' : `+${hourIdx}h`}
                </span>
              </p>
            </div>
            <button
              onClick={() => setPlaying(p => !p)}
              className="w-8 h-8 rounded-full bg-[#0C2A1F] text-white flex items-center justify-center hover:opacity-90"
              aria-label={playing ? 'Pause forecast animation' : 'Play forecast animation'}
            >
              {playing ? <Pause className="w-3.5 h-3.5" /> : <Play className="w-3.5 h-3.5 ml-0.5" />}
            </button>
          </div>
          <input
            type="range"
            min={0}
            max={Math.max(0, times.length - 1)}
            value={hourIdx}
            onChange={e => { setPlaying(false); onChange(Number(e.target.value)) }}
            className="w-full accent-[#00D15A]"
            aria-label="Forecast hour"
          />
          <div className="flex justify-between text-[9px] text-gray-400 mt-0.5">
            {times.filter((_, i) => i % 24 === 0).map(t => <span key={t}>{dayHourLabel(t)}</span>)}
          </div>
          <WeatherSourceNote className="mt-2" />
        </>
      )}
    </div>
  )
}

/* ── Legend section ─────────────────────────────────────────────── */

export function WeatherLegendSection({ layers }: { layers: Record<WeatherLayerKey, boolean> }) {
  if (!layers.dust && !layers.visibility && !layers.wind) return null
  const rows = layers.dust
    ? PM10_BANDS.map(b => ({ color: b.color, label: `PM10 ${b.label}` }))
    : layers.visibility
      ? VIS_BANDS.map(b => ({ color: b.color, label: `Visibility ${b.label}` }))
      : []
  return (
    <>
      <div className="border-t border-gray-100 my-0.5" />
      {rows.map(({ color, label }) => (
        <div key={label} className="flex items-center gap-2">
          <span className="w-3 h-3 rounded-sm shrink-0" style={{ backgroundColor: color, opacity: 0.8 }} />
          <span className="text-[11px] text-gray-600">{label}</span>
        </div>
      ))}
      {layers.wind && (
        <>
          {[
            { color: '#0284C7', label: `Wind gusts < ${T.crane.gustCaution} km/h` },
            { color: '#F59E0B', label: `Gusts ${T.crane.gustCaution}–${T.crane.gustStop} km/h` },
            { color: '#EF4444', label: `Gusts ≥ ${T.crane.gustStop} (crane stop)` },
          ].map(({ color, label }) => (
            <div key={label} className="flex items-center gap-2">
              <ArrowUp className="w-3 h-3 shrink-0" style={{ color }} strokeWidth={3} />
              <span className="text-[11px] text-gray-600">{label}</span>
            </div>
          ))}
        </>
      )}
    </>
  )
}

/* ── Compact site weather summary for the control panel ─────────── */

function dustOutlook(hourly: { time: string; pm10: number | null }[]): { text: string; tone: 'ok' | 'warn' | 'bad' } {
  const lim = T.pm10.caution
  const now = hourly[0]?.pm10
  if (now == null) return { text: 'Dust forecast unavailable', tone: 'ok' }
  if (now >= lim) {
    const clear = hourly.find(h => h.pm10 != null && h.pm10 < lim)
    return clear
      ? { text: `Dusty now · easing by ${hourLabel(clear.time)}`, tone: now >= T.pm10.stop ? 'bad' : 'warn' }
      : { text: 'Dusty for the next 24 h', tone: now >= T.pm10.stop ? 'bad' : 'warn' }
  }
  const arrive = hourly.find(h => h.pm10 != null && h.pm10 >= lim)
  return arrive
    ? { text: `Dust expected from ${hourLabel(arrive.time)} (PM10 ${Math.round(arrive.pm10!)})`, tone: 'warn' }
    : { text: 'No dust event in next 24 h', tone: 'ok' }
}

export function SiteWeatherSummary({ siteId }: { siteId: string }) {
  const { data, loading } = useSiteWeather(siteId)
  if (!data) {
    return (
      <p className="text-[11px] text-gray-400 flex items-center gap-1.5">
        {loading && <Loader2 className="w-3 h-3 animate-spin" />}
        {loading ? 'Loading site weather…' : 'Site weather unavailable'}
      </p>
    )
  }
  const c = data.current
  const outlook = dustOutlook(data.hourly)
  const visKm = c.visibilityM == null ? null : c.visibilityM / 1000
  const items = [
    { label: 'Wind',  value: `${Math.round(c.windKmh)}`, unit: `km/h ${compass(c.windDir)}` },
    { label: 'Gusts', value: `${Math.round(c.gustKmh)}`, unit: 'km/h', warn: c.gustKmh >= T.crane.gustCaution },
    { label: 'Vis.',  value: visKm == null ? '—' : visKm >= 10 ? '10+' : visKm.toFixed(1), unit: 'km', warn: c.visibilityM != null && c.visibilityM < T.visibility.caution },
    { label: 'PM10',  value: c.pm10 == null ? '—' : `${Math.round(c.pm10)}`, unit: 'µg/m³', warn: (c.pm10 ?? 0) >= T.pm10.caution },
  ]
  return (
    <div>
      <div className="grid grid-cols-4 gap-1">
        {items.map(i => (
          <div key={i.label} className={cn('rounded-lg py-1.5 text-center', i.warn ? 'bg-amber-50' : 'bg-slate-50')}>
            <p className="text-[9px] text-gray-400 font-semibold uppercase">{i.label}</p>
            <p className={cn('text-[13px] font-bold leading-tight', i.warn ? 'text-amber-600' : 'text-gray-800')}>{i.value}</p>
            <p className="text-[8px] text-gray-400 leading-none">{i.unit}</p>
          </div>
        ))}
      </div>
      <p className={cn(
        'mt-1.5 text-[11px] font-semibold',
        outlook.tone === 'bad' ? 'text-red-600' : outlook.tone === 'warn' ? 'text-amber-600' : 'text-emerald-700',
      )}>
        {outlook.tone === 'ok' ? '✓' : '⚠'} {outlook.text}
      </p>
    </div>
  )
}
