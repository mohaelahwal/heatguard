'use client'

import dynamic from 'next/dynamic'
import { Check, Minus, Wifi, WifiOff, TriangleAlert, Sparkles } from 'lucide-react'
import { cn } from '@/lib/utils'
import { useWm } from '@/lib/wm/context'
import { SENSOR_LABEL, STATIONS, type SensorKey } from '@/lib/wm/config'
import { compass, formatVis } from '@/lib/wm/physics'
import { Card, ZonePill } from '@/components/wm/ui'
import { askWm } from '@/components/wm/ai-dock'

const RegionMap = dynamic(() => import('@/components/wm/region-map'), { ssr: false })

const SENSORS: SensorKey[] = ['ta', 'rh', 'wind', 'pressure', 'solar', 'globe', 'visibility', 'dust']

const GAPS = [
  { gap: 'No black-globe temperature at any station', impact: 'TWL uses an estimated globe temperature (from solar radiation & wind) — conservative but not measured.', fix: '13 × black-globe / TWL sensor (one per station) or WBGT-TWL monitors at work fronts', req: 'R1 · R2' },
  { gap: 'No visibility / fog sensors', impact: 'Journey decisions rely on modelled visibility and CCTV checks.', fix: '6 × forward-scatter visibility sensors (one per journey route + one at the main plant)', req: 'R1 · §4' },
  { gap: 'No dust / PM10 measurement', impact: 'Dust exposure and storm arrival use model data.', fix: 'Optional optical PM10 monitor for exposure and PPE decisions', req: 'R1' },
  { gap: 'Well-pad stations wired analogue to Fire & Gas', impact: 'Muir Matheson values (4–20 mA) go to the F&G system only, not to a network interface.', fix: 'Read the values read-only from F&G or the DCS; otherwise loop isolators + remote I/O at each pad under MOC', req: 'R1 · R6' },
  { gap: 'Main-plant data taken through NM10 software', impact: 'A PC application between the station and the edge adds a failure point.', fix: 'Read each MAWS301 at its logger through a spare serial port and gateway; keep NM10 export as fallback', req: 'R1' },
  { gap: 'No local TWL indication in the field', impact: 'Workers rely on radio and PAGA to know the current zone.', fix: '13 × Ex-rated LED TWL beacons, one per station, driven automatically by the zone', req: 'R2' },
  { gap: 'Well pads: no solar radiation or pressure', impact: 'Globe estimate at well pads borrows main-plant solar data.', fix: 'Black-globe sensors close most of this gap; pyranometers optional after survey', req: 'R1 · R2' },
]

export default function StationsPage() {
  const { snapshot: s, settings } = useWm()
  if (!s) return null
  const coverage = SENSORS.map(k => ({ k, n: STATIONS.filter(st => st.sensors.includes(k)).length }))

  return (
    <div className="space-y-5">
      <div className="grid grid-cols-1 xl:grid-cols-12 gap-5">
        <Card className="xl:col-span-7 !p-0 overflow-hidden" >
          <div className="relative h-[420px] bg-[#0C2A1F]">
            <RegionMap snap={s} intro={false} introKey={0} onIntroDone={() => {}} interactive focus="site" />
            <div className="absolute left-3 top-3 rounded-xl bg-[#0C2A1F]/80 text-white px-3 py-2 text-[11px]">
              <p className="font-bold">Station network · 13 stations</p>
              <p className="text-white/60">4 × Vaisala MAWS301 (main plant) · 9 × Muir Matheson (well pads)</p>
            </div>
          </div>
        </Card>
        <Card tone="mint" className="xl:col-span-5" title="Sensor coverage" subtitle="How many of the 13 stations measure each parameter">
          <div className="space-y-2">
            {coverage.map(c => (
              <div key={c.k} className="flex items-center gap-3">
                <span className="w-24 text-[12px] text-gray-600">{SENSOR_LABEL[c.k]}</span>
                <div className="flex-1 h-2.5 rounded-full bg-slate-100 overflow-hidden">
                  <div className={cn('h-full rounded-full', c.n === 0 ? 'bg-red-400' : c.n < 13 ? 'bg-amber-400' : 'bg-[#00D15A]')} style={{ width: `${Math.max(3, (c.n / 13) * 100)}%` }} />
                </div>
                <span className={cn('w-10 text-right text-[12px] font-bold', c.n === 0 ? 'text-red-600' : 'text-gray-800')}>{c.n}/13</span>
              </div>
            ))}
          </div>
        </Card>
      </div>

      <Card title="Live station readings" subtitle="Selected time on the timeline · decisions exclude offline stations">
        <div className="overflow-x-auto -mx-1">
          <table className="w-full text-[12px] min-w-[1100px]">
            <thead>
              <tr className="text-left text-[10px] uppercase text-gray-400">
                <th className="py-2 px-1">Station</th><th>Model / comms</th><th>Status</th><th>Ta</th><th>RH</th><th>Wind</th><th>Visibility</th><th>Dust</th><th>TWL</th>
                {SENSORS.map(k => <th key={k} className="text-center px-1">{SENSOR_LABEL[k].split(' ')[0]}</th>)}
              </tr>
            </thead>
            <tbody>
              {s.stations.map(st => (
                <tr key={st.id} className="border-t border-slate-100">
                  <td className="py-2 px-1"><p className="font-bold text-gray-900">{st.id}</p><p className="text-[10.5px] text-gray-400">{st.name}</p></td>
                  <td><p>{st.model}</p><p className="text-[10.5px] text-gray-400">{STATIONS.find(x => x.id === st.id)!.comms}</p></td>
                  <td>{st.stale
                    ? <span className="inline-flex items-center gap-1 text-red-600 font-semibold"><WifiOff className="w-3.5 h-3.5" />{st.lastSeenMin} min</span>
                    : <span className="inline-flex items-center gap-1 text-emerald-600 font-semibold"><Wifi className="w-3.5 h-3.5" />{st.lastSeenMin} min</span>}</td>
                  <td>{st.ta}°C</td><td>{st.rh}%</td>
                  <td>{st.windKmh} <span className="text-gray-400">/{st.gustKmh}</span> {compass(st.windDir)}</td>
                  <td><span className={cn('inline-block px-2 py-0.5 rounded-lg text-[11.5px] font-semibold',
                    st.visM < settings.thresholds.visStop ? 'bg-red-50 text-red-700' : st.visM < settings.thresholds.visGo ? 'bg-amber-50 text-amber-700' : 'bg-emerald-50 text-emerald-700')}>{formatVis(st.visM)}</span></td>
                  <td><span className={cn('inline-block px-2 py-0.5 rounded-lg text-[11.5px] font-semibold',
                    st.dust >= settings.thresholds.dustStop ? 'bg-red-50 text-red-700' : st.dust >= settings.thresholds.dustCaution ? 'bg-amber-50 text-amber-700' : 'text-gray-700')}>{st.dust.toLocaleString()}</span></td>
                  <td>{st.stale ? '—' : <span className="flex items-center gap-1.5">{st.twl}<ZonePill zone={st.zone} /></span>}</td>
                  {SENSORS.map(k => <td key={k} className="text-center">{st.sensors.includes(k) ? <Check className="w-3.5 h-3.5 text-emerald-600 inline" /> : <Minus className="w-3.5 h-3.5 text-gray-300 inline" />}</td>)}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </Card>

      <Card title={<span className="flex items-center gap-2"><TriangleAlert className="w-4 h-4 text-amber-500" /> Data gaps & additional instrumentation (R1)</span>}
        subtitle="What the existing network cannot measure for the proposed use cases"
        action={<button onClick={() => askWm('Explain the instrumentation gaps in the station network and which additions matter most for TWL and journey safety.')} className="text-[12px] font-semibold text-[#00A847] flex items-center gap-1"><Sparkles className="w-3.5 h-3.5" /> Ask AI</button>}>
        <div className="grid md:grid-cols-2 xl:grid-cols-3 gap-3">
          {GAPS.map(g => (
            <div key={g.gap} className="rounded-2xl bg-slate-50 p-4">
              <div className="flex items-start justify-between gap-2"><p className="text-[13px] font-bold text-gray-900">{g.gap}</p><span className="text-[10px] font-bold text-gray-400 shrink-0">{g.req}</span></div>
              <p className="text-[11.5px] text-gray-500 mt-1.5">{g.impact}</p>
              <p className="text-[11.5px] text-[#00804A] font-semibold mt-2">→ {g.fix}</p>
            </div>
          ))}
        </div>
      </Card>
    </div>
  )
}
