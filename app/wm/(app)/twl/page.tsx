'use client'

import { ResponsiveContainer, BarChart, Bar, XAxis, YAxis, Tooltip, Cell, ReferenceLine, ReferenceArea } from 'recharts'
import { Sparkles, Flame, Info, Lightbulb } from 'lucide-react'
import { cn } from '@/lib/utils'
import { useWm } from '@/lib/wm/context'
import { STATIONS, beaconDrive, type TwlZone } from '@/lib/wm/config'
import { AdditionalTag, Card, ZonePill } from '@/components/wm/ui'
import { askWm } from '@/components/wm/ai-dock'

const ORDER: TwlZone[] = ['unrestricted', 'acclimatisation', 'buffer', 'withdrawal']

export default function TwlPage() {
  const { snapshot: s, settings, updateSettings, mode, setMode, features } = useWm()
  if (!s) return null
  const zones = settings.zones
  const live = s.stations.filter(x => !x.stale)
  const counts = ORDER.map(z => ({ z, n: live.filter(x => x.zone === z).length }))
  const allClear = live.every(x => x.zone === 'unrestricted')

  function edit(z: TwlZone, field: 'workRest' | 'hydration' | 'controls', value: string) {
    updateSettings({ zones: { ...zones, [z]: { ...zones[z], [field]: value } } })
  }

  return (
    <div className="space-y-5">
      {allClear && mode !== 'heat' && (
        <div className="rounded-2xl bg-amber-50 ring-1 ring-amber-200 px-4 py-3 flex flex-wrap items-center gap-3 text-[12px] text-amber-800">
          <Info className="w-4 h-4" /> All stations are Unrestricted under current conditions ({s.plant.ta}°C). Switch to Heatwave to view TWL zones and controls.
          <button onClick={() => setMode('heat')} className="ml-auto flex items-center gap-1.5 font-bold bg-amber-500 text-white rounded-xl px-3 py-1.5"><Flame className="w-3.5 h-3.5" /> Heatwave</button>
        </div>
      )}

      {/* zone cards (editable controls) */}
      <div className="grid sm:grid-cols-2 xl:grid-cols-4 gap-4">
        {ORDER.map(z => {
          const zc = zones[z]
          const n = counts.find(c => c.z === z)!.n
          return (
            <div key={z} className="bg-white rounded-3xl border border-slate-100 shadow-sm p-4" style={{ borderTop: `4px solid ${zc.color}` }}>
              <div className="flex items-center justify-between">
                <ZonePill zone={z} />
                <span className="text-[11px] text-gray-400">{z === 'unrestricted' ? `≥ ${zc.min}` : z === 'withdrawal' ? `< ${zones.buffer.min}` : `${zc.min}–${z === 'acclimatisation' ? zones.unrestricted.min : zones.acclimatisation.min}`} W/m²</span>
              </div>
              <p className="text-3xl font-bold text-gray-900 mt-2">{n}<span className="text-[12px] text-gray-400 font-medium ml-1">stations</span></p>
              <div className="mt-3 space-y-2">
                {([['workRest', 'Work / rest'], ['hydration', 'Hydration'], ['controls', 'Controls']] as const).map(([f, label]) => (
                  <label key={f} className="block">
                    <span className="text-[10px] uppercase font-semibold text-gray-400">{label}</span>
                    <input value={zc[f]} onChange={e => edit(z, f, e.target.value)} className="w-full text-[12px] text-gray-800 bg-slate-50 rounded-lg px-2 py-1.5 outline-none focus:ring-2 focus:ring-[#00D15A]/30" />
                  </label>
                ))}
              </div>
            </div>
          )
        })}
      </div>
      <p className="text-[11px] text-gray-400 -mt-2">Controls are configurable to match customer-approved procedures (saved in this browser).</p>

      <div className="grid xl:grid-cols-12 gap-5">
        <Card className="xl:col-span-5" title="TWL by station" subtitle="Lower = more heat stress">
          <div className="h-[300px]">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={live.map(x => ({ id: x.id, twl: x.twl, zone: x.zone }))} layout="vertical" margin={{ left: 6, right: 16 }}>
                <XAxis type="number" domain={[60, 380]} tick={{ fontSize: 10, fill: '#9CA3AF' }} />
                <YAxis type="category" dataKey="id" width={48} tick={{ fontSize: 10, fill: '#374151' }} />
                <Tooltip formatter={(v: unknown) => [`${v} W/m²`, 'TWL']} contentStyle={{ borderRadius: 10, fontSize: 11 }} />
                {/* zone bands behind the bars */}
                <ReferenceArea x1={60} x2={zones.buffer.min} fill={zones.withdrawal.color} fillOpacity={0.08} />
                <ReferenceArea x1={zones.buffer.min} x2={zones.acclimatisation.min} fill={zones.buffer.color} fillOpacity={0.08} />
                <ReferenceArea x1={zones.acclimatisation.min} x2={zones.unrestricted.min} fill={zones.acclimatisation.color} fillOpacity={0.08} />
                <ReferenceArea x1={zones.unrestricted.min} x2={380} fill={zones.unrestricted.color} fillOpacity={0.06} />
                <ReferenceLine x={zones.buffer.min} stroke="#EF4444" strokeDasharray="3 3" />
                <ReferenceLine x={zones.unrestricted.min} stroke="#00D15A" strokeDasharray="3 3" />
                <Bar dataKey="twl" radius={[0, 6, 6, 0]}>{live.map(x => <Cell key={x.id} fill={zones[x.zone].color} />)}</Bar>
              </BarChart>
            </ResponsiveContainer>
          </div>
        </Card>

        <Card className="xl:col-span-7" title="Station heat-stress detail" subtitle="Tg est. = globe temperature estimated (no black-globe sensor installed)"
          action={features.ai && <button onClick={() => askWm('Which stations need heat-stress controls right now, and what exactly should supervisors do at each?')} className="text-[12px] font-semibold text-[#00A847] flex items-center gap-1"><Sparkles className="w-3.5 h-3.5" /> Ask AI</button>}>
          <div className="overflow-x-auto">
            <table className="w-full text-[12px] min-w-[640px]">
              <thead><tr className="text-left text-[10px] uppercase text-gray-400"><th className="py-2">Station</th><th>Ta</th><th>RH</th><th>Twb</th><th>Tg</th><th>Wind</th><th>TWL</th><th>Zone</th><th>Work / rest</th></tr></thead>
              <tbody>{s.stations.map(x => (
                <tr key={x.id} className="border-t border-slate-100">
                  <td className="py-2 font-bold">{x.id}</td><td>{x.ta}°</td><td>{x.rh}%</td><td>{x.twb}°</td>
                  <td>{x.tg}°{x.tgEstimated && <span className="text-[9px] text-amber-600 ml-1">est.</span>}</td>
                  <td>{(x.windKmh / 3.6).toFixed(1)} m/s</td>
                  <td className="font-bold">{x.stale ? '—' : x.twl}</td>
                  <td>{x.stale ? <span className="text-gray-400">offline</span> : <ZonePill zone={x.zone} />}</td>
                  <td className="text-gray-600">{x.stale ? '—' : zones[x.zone].workRest}</td>
                </tr>
              ))}</tbody>
            </table>
          </div>
        </Card>
      </div>

      {features.beacons && <Card title={<span className="flex items-center gap-2"><Lightbulb className="w-4 h-4 text-amber-500" /> Field TWL beacons <AdditionalTag /></span>}
        subtitle="One Ex-rated LED beacon per station shows the TWL zone to people in the field. The colour follows the zone automatically; withdrawal flashes red. If a station's data is lost, its beacon flashes white.">
        <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 xl:grid-cols-7 gap-2.5">
          {s.stations.map(x => {
            const st = STATIONS.find(y => y.id === x.id)!
            const color = x.stale ? '#E5E7EB' : zones[x.zone].color
            const flashing = x.stale || x.zone === 'withdrawal'
            return (
              <div key={x.id} className="rounded-2xl bg-[#0C2A1F] text-white p-3 flex flex-col items-center text-center">
                <span className={cn('w-7 h-7 rounded-full', flashing && 'animate-pulse')} style={{ background: color, boxShadow: `0 0 14px 3px ${color}99` }} />
                <p className="mt-2 text-[12px] font-bold">{x.id}</p>
                <p className="text-[10.5px] text-white/70">{x.stale ? 'No data · fail-safe' : `${zones[x.zone].label}${flashing ? ' · flashing' : ''}`}</p>
                <p className="mt-1 text-[9.5px] text-white/40 leading-tight">{beaconDrive(st.area)}</p>
              </div>
            )
          })}
        </div>
      </Card>}

      <Card tone="mint" title="TWL calculation & alerting logic">
        <div className="grid md:grid-cols-3 gap-5 text-[12px] text-gray-600 leading-relaxed">
          <div>
            <p className="font-bold text-gray-900 mb-1">Inputs</p>
            <p>Dry bulb, humidity and wind from each station; wet bulb derived; all read from the DCS. No station measures black-globe temperature or solar radiation, so globe temperature is <b>estimated</b> from air temperature, wind and the solar radiation calculated for the site and time of day; barometric pressure from both station types.</p>
          </div>
          <div>
            <p className="font-bold text-gray-900 mb-1">Model</p>
            <p>Heat-balance model in the spirit of Brake &amp; Bates (2002): maximum sustainable metabolic rate (W/m²) given convective, radiative and evaporative heat exchange for acclimatised, hydrated workers in light work clothing. Final implementation follows the customer-approved TWL procedure and is checked against ADNOC&apos;s current TWL readings.</p>
          </div>
          <div>
            <p className="font-bold text-gray-900 mb-1">Alerting</p>
            <p>Zone changes raise alerts per station{features.beacons ? <> and set the station&apos;s field beacon</> : null}: <b>Buffer</b> → supervisor alert + PAGA advisory; <b>Withdrawal</b> → critical alert, PAGA (EN/HI/AR) and access restriction through EBI (Red Zone boom barrier at the main plant). PAGA and access actions need operator approval unless the HSE-approved cause-and-effect sets the row to automatic. Persistence and hysteresis limits, agreed with HSE during configuration, prevent flapping; offline stations are excluded and flagged.</p>
          </div>
        </div>
      </Card>
    </div>
  )
}
