'use client'

import { Eye, CloudFog, Wind, Thermometer, Route, Siren, Droplets, Gauge, RadioTower } from 'lucide-react'
import { useWm } from '@/lib/wm/context'
import { DEFAULT_ZONE_CONTROLS, FEATURES } from '@/lib/wm/config'
import { compass, formatVis } from '@/lib/wm/physics'
import { DECISION_STYLE, timeLabel } from './ui'

function Metric({ icon: Icon, label, value, sub, color }: { icon: React.ElementType; label: string; value: React.ReactNode; sub?: React.ReactNode; color?: string }) {
  return (
    <div className="min-w-0 px-4 py-3 rounded-2xl bg-white/[0.05] ring-1 ring-white/[0.07]">
      <p className="flex items-center gap-1.5 text-[9.5px] uppercase tracking-wider font-bold text-white/50"><Icon className="w-3.5 h-3.5" />{label}</p>
      <p className="text-[19px] font-bold leading-tight mt-0.5 truncate" style={color ? { color } : undefined}>{value}</p>
      {sub && <div className="text-[10.5px] text-white/55 truncate">{sub}</div>}
    </div>
  )
}

/** site status at the selected time — shown on every page so the key numbers are always in view */
export function StatusBand() {
  const { snapshot: s, settings } = useWm()
  if (!s) return null
  const t = settings.thresholds
  const visD = s.plant.minVisM < t.visStop ? 'stop' : s.plant.minVisM < t.visGo ? 'caution' : 'go'
  const n = { go: 0, caution: 0, stop: 0 }
  s.routes.forEach(r => { n[r.decision]++ })
  const critical = s.alerts.filter(a => a.severity === 'critical').length
  const zone = DEFAULT_ZONE_CONTROLS[s.plant.worstZone]

  return (
    <div className="relative mb-5 rounded-3xl bg-gradient-to-br from-[#0C2A1F] via-[#0F3526] to-[#124232] p-3 text-white shadow-lg overflow-hidden">
      <div className="pointer-events-none absolute -right-16 -top-20 w-64 h-64 rounded-full bg-[#00D15A]/10 blur-3xl" />
      <div className="relative flex items-center justify-between px-2 pb-2">
        <p className="text-[10px] uppercase tracking-[0.25em] font-bold text-[#00D15A]">Site status · {timeLabel(s.time)}</p>
        <p className="text-[10px] text-white/45">{s.plant.online}/{s.plant.total} stations reporting</p>
      </div>
      <div className="relative grid grid-cols-2 md:grid-cols-3 xl:grid-cols-6 gap-2">
        {FEATURES.journeys ? (<>
          <Metric icon={Eye} label="Min visibility" value={formatVis(s.plant.minVisM)} color={DECISION_STYLE[visD].hex} sub={`STOP < ${t.visStop} m · GO ≥ ${t.visGo} m`} />
          <Metric icon={Route} label="Journeys" value={
          <span className="flex items-center gap-2 text-[15px]">
            {(['go', 'caution', 'stop'] as const).map(d => (
              <span key={d} className="flex items-center gap-1"><span className="w-2 h-2 rounded-full" style={{ background: DECISION_STYLE[d].hex }} />{n[d]}</span>
            ))}
          </span>} sub={
          <span className="flex h-1.5 mt-1 rounded-full overflow-hidden bg-white/10">
            {(['go', 'caution', 'stop'] as const).map(d => <span key={d} style={{ width: `${(n[d] / s.routes.length) * 100}%`, background: DECISION_STYLE[d].hex }} />)}
          </span>} />
          <Metric icon={CloudFog} label="Airborne dust" value={<>{s.plant.maxDust.toLocaleString()}<span className="text-[10px] text-white/50 ml-1">µg/m³</span></>}
          color={s.plant.maxDust >= t.dustStop ? '#F87171' : s.plant.maxDust >= t.dustCaution ? '#FBBF24' : undefined} />
        </>) : (<>
          <Metric icon={Droplets} label="Air temp · humidity" value={<>{s.plant.ta}<span className="text-[12px] text-white/50">°C · {s.plant.rh}%</span></>} sub="Main plant average" />
          <Metric icon={Gauge} label="Pressure" value={<>{s.stations[0]?.pressure ?? '—'}<span className="text-[10px] text-white/50 ml-1">hPa</span></>} sub="From the DCS" />
          <Metric icon={RadioTower} label="Stations" value={`${s.plant.online}/${s.plant.total}`} sub={s.plant.total - s.plant.online ? `${s.plant.total - s.plant.online} offline (comms)` : 'all reporting'} />
        </>)}
        <Metric icon={Wind} label="Wind · gusts" value={<>{s.plant.windKmh}<span className="text-[12px] text-white/50"> / {s.plant.gustKmh} km/h</span></>}
          sub={`From ${compass(s.plant.windDir)} · crane ${t.craneGustStop} km/h`} color={s.plant.gustKmh >= t.craneGustStop ? '#F87171' : undefined} />
        <Metric icon={Thermometer} label="Worst TWL" value={<>{s.plant.minTwl}<span className="text-[10px] text-white/50 ml-1">W/m²</span></>} color={zone.color} sub={`${zone.label} · Ta ${s.plant.ta}°C`} />
        <Metric icon={Siren} label="Alerts" value={s.alerts.length} color={critical ? '#F87171' : s.alerts.length ? '#FBBF24' : '#00D15A'}
          sub={critical ? `${critical} critical` : 'none critical'} />
      </div>
    </div>
  )
}
