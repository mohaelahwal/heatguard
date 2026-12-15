'use client'

import dynamic from 'next/dynamic'
import { Check, Minus, Wifi, WifiOff, TriangleAlert, Sparkles } from 'lucide-react'
import { cn } from '@/lib/utils'
import { useWm } from '@/lib/wm/context'
import { SENSOR_LABEL, STATIONS, type SensorKey } from '@/lib/wm/config'
import { compass, formatVis } from '@/lib/wm/physics'
import { AdditionalTag, Card, ZonePill } from '@/components/wm/ui'
import { askWm } from '@/components/wm/ai-dock'

const RegionMap = dynamic(() => import('@/components/wm/region-map'), { ssr: false })

const ALL_SENSORS: SensorKey[] = ['ta', 'rh', 'wind', 'pressure', 'solar', 'globe', 'visibility', 'dust']
const INSTALLED_SENSORS: SensorKey[] = ['ta', 'rh', 'wind', 'pressure']

/* installed stations and sensors as reported by ADNOC (Q1–Q4, clarifications C-1 and C-2) */
const INSTALLED = [
  { type: '4 × Vaisala · main gas plant (PKG 2, 3 and 4)', logger: 'QML201 logger → dedicated WMS system (NM10) → Modbus → DCS', items: [['Temperature', 'HMT333'], ['Relative humidity', 'HMT337'], ['Barometric pressure', 'PMT16A'], ['Wind speed & direction', 'WMT703']] },
  { type: '9 × Muir Matheson · well pads (PKG 01)', logger: 'CR1000 logger → analogue signals, directly to the DCS', items: [['Temperature & humidity', 'CSI HygroVUE10'], ['Barometric pressure', 'CSI BaroVUE10'], ['Wind speed & direction', 'Windsonic60 (ultrasonic)']] },
]

/* how the platform handles the site as reported (questionnaire answers) */
const NOTES = [
  { gap: 'Two paths into the DCS', impact: 'Main plant: 4 Vaisala stations report to a dedicated WMS system, which passes the values to the DCS over Modbus. Well pads: 9 Muir Matheson stations are wired analogue directly to the DCS.', fix: 'Both paths end in Experion R530; data age is checked per path', req: 'Q4 · C-1 · C-2' },
  { gap: 'Station data from the control system', impact: 'ADNOC prefers the new system to collect station data from the DCS.', fix: 'All 13 stations read from Honeywell Experion R530 over Modbus TCP; nothing connected at the stations, loggers or WMS', req: 'Q6, Q7' },
  { gap: 'No plant historian, no historical weather data', impact: 'There is no past site data to start from.', fix: 'Heatguard keeps its own history of readings, TWL, alarms and actions from commissioning', req: 'Q9, Q10' },
  { gap: 'No black-globe or solar radiation sensor', impact: 'TWL needs radiant heat, which no station measures.', fix: 'Globe temperature estimated from air temperature, wind and the calculated sun position; shown as estimated', req: 'Q2' },
]

const GAPS = [
  { gap: 'No black-globe temperature or solar radiation at any station', impact: 'TWL uses an estimated globe temperature (from modelled solar radiation, dust and wind) — conservative but not measured.', fix: '13 × Zone 1 black-globe sensors (one per station), wired to the station logger or a DCS input', req: 'Additional' },
  { gap: 'No visibility / fog sensors', impact: 'Journey decisions rely on modelled visibility and CCTV checks.', fix: '6 × Zone 1 forward-scatter visibility sensors (one per journey route + one at the main plant), read through the DCS', req: 'Additional' },
  { gap: 'No dust / PM10 measurement', impact: 'Dust exposure and storm arrival use model data.', fix: 'Optional optical PM10 monitor for exposure and PPE decisions', req: 'Additional' },
  { gap: 'No plant historian, no historical weather data', impact: 'Forecast models cannot be trained on past site data from day one.', fix: 'On-site time-series store from commissioning; nowcasting first, trained forecasts as data builds up', req: 'Additional' },
  { gap: 'No local TWL indication in the field', impact: 'Workers rely on radio and PAGA to know the current zone.', fix: '13 × Zone 1 Ex LED TWL beacons, one per station, driven automatically by the zone', req: 'Additional' },
  { gap: 'No rain gauge', impact: 'Heavy rain on site is confirmed only by NCM warnings and CCTV.', fix: 'Optional tipping-bucket rain gauge at one main-plant station', req: 'Additional' },
]

export default function StationsPage() {
  const { snapshot: s, settings, features } = useWm()
  if (!s) return null
  const SENSORS = features.newSensors ? ALL_SENSORS : INSTALLED_SENSORS
  const coverage = SENSORS.map(k => ({ k, n: STATIONS.filter(st => st.sensors.includes(k)).length }))

  return (
    <div className="space-y-5">
      <div className="grid grid-cols-1 xl:grid-cols-12 gap-5">
        <Card className="xl:col-span-7 !p-0 overflow-hidden" >
          <div className="relative h-[420px] bg-[#0C2A1F]">
            <RegionMap snap={s} intro={false} introKey={0} onIntroDone={() => {}} interactive focus="site" />
            <div className="absolute left-3 top-3 rounded-xl bg-[#0C2A1F]/80 text-white px-3 py-2 text-[11px]">
              <p className="font-bold">Station network</p>
              <p className="text-white/60">4 Vaisala (main plant) · 9 Muir Matheson (well pads) · all read from the DCS</p>
            </div>
          </div>
        </Card>
{features.newSensors ? (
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
        ) : (
        <Card tone="mint" className="xl:col-span-5" title="Installed sensors" subtitle="As reported by ADNOC · read through the DCS">
          <div className="space-y-3">
            {INSTALLED.map(t => (
              <div key={t.type} className="rounded-2xl bg-white/70 p-3">
                <p className="text-[12.5px] font-bold text-gray-900">{t.type}</p>
                <p className="text-[10.5px] text-gray-400 mb-1.5">{t.logger}</p>
                {t.items.map(([what, model]) => (
                  <div key={what} className="flex items-center justify-between text-[12px] py-0.5"><span className="text-gray-600 flex items-center gap-1.5"><Check className="w-3.5 h-3.5 text-emerald-600" />{what}</span><span className="font-semibold text-gray-800">{model}</span></div>
                ))}
              </div>
            ))}
          </div>
        </Card>
        )}
      </div>

      <Card title="Live station readings" subtitle="Selected time on the timeline · decisions exclude offline stations">
        <div className="overflow-x-auto -mx-1">
          <table className={cn('w-full text-[12px]', features.dustStorm ? 'min-w-[1100px]' : 'min-w-[860px]')}>
            <thead>
              <tr className="text-left text-[10px] uppercase text-gray-400">
                <th className="py-2 px-1">Station</th><th>Model / comms</th><th>Status</th><th>Ta</th><th>RH</th><th>Wind</th>{features.dustStorm && <><th>Visibility</th><th>Dust</th></>}<th>Pressure</th><th>TWL</th>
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
                  {features.dustStorm && <>
                  <td><span className={cn('inline-block px-2 py-0.5 rounded-lg text-[11.5px] font-semibold',
                    st.visM < settings.thresholds.visStop ? 'bg-red-50 text-red-700' : st.visM < settings.thresholds.visGo ? 'bg-amber-50 text-amber-700' : 'bg-emerald-50 text-emerald-700')}>{formatVis(st.visM)}</span></td>
                  <td><span className={cn('inline-block px-2 py-0.5 rounded-lg text-[11.5px] font-semibold',
                    st.dust >= settings.thresholds.dustStop ? 'bg-red-50 text-red-700' : st.dust >= settings.thresholds.dustCaution ? 'bg-amber-50 text-amber-700' : 'text-gray-700')}>{st.dust.toLocaleString()}</span></td>
                  </>}
                  <td>{st.pressure} hPa</td>
                  <td>{st.stale ? '—' : <span className="flex items-center gap-1.5">{st.twl}<ZonePill zone={st.zone} /></span>}</td>
                  {SENSORS.map(k => <td key={k} className="text-center">{st.sensors.includes(k) ? <Check className="w-3.5 h-3.5 text-emerald-600 inline" /> : <Minus className="w-3.5 h-3.5 text-gray-300 inline" />}</td>)}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </Card>

      <Card title={features.newSensors ? <span className="flex items-center gap-2"><TriangleAlert className="w-4 h-4 text-amber-500" /> Data gaps & additional instrumentation <AdditionalTag /></span> : 'Data path and notes'}
        subtitle={features.newSensors ? 'What the existing network cannot measure for the proposed use cases' : 'How the platform works with the stations as reported by ADNOC'}
        action={features.ai && <button onClick={() => askWm('Explain the instrumentation gaps in the station network and which additions matter most for TWL and journey safety.')} className="text-[12px] font-semibold text-[#00A847] flex items-center gap-1"><Sparkles className="w-3.5 h-3.5" /> Ask AI</button>}>
        <div className={cn('grid md:grid-cols-2 gap-3', features.newSensors ? 'xl:grid-cols-3' : 'xl:grid-cols-4')}>
          {(features.newSensors ? GAPS : NOTES).map(g => (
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
