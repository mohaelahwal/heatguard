'use client'

import { useMemo, useState } from 'react'
import Link from 'next/link'
import { Truck, Video, X, Sparkles, CircleCheck, Ban, Clock, Route as RouteIcon, Settings } from 'lucide-react'
import { ResponsiveContainer, AreaChart, Area, XAxis, YAxis, ReferenceLine, Tooltip } from 'recharts'
import { cn } from '@/lib/utils'
import { useWm } from '@/lib/wm/context'
import { CAMERAS, ROUTES } from '@/lib/wm/config'
import { formatVis } from '@/lib/wm/physics'
import type { CameraStatus, Decision } from '@/lib/wm/snapshot'
import { Card, DecisionPill, DECISION_STYLE, OptionTag, timeLabel } from '@/components/wm/ui'
import { CameraFeed } from '@/components/wm/camera-feed'
import { askWm } from '@/components/wm/ai-dock'

interface LogEntry { id: number; route: string; team: string; vehicles: number; decision: Decision; at: string; outcome: string }

const CHECKS = [
  'Radio check with control room completed',
  'Vehicles: headlights, hazard lights, fuel, water & dust masks',
  'Journey plan and ETA logged with ERT',
  'Convoy leader assigned (≥ 2 vehicles in CAUTION)',
]

export default function JourneysPage() {
  const { snapshot: s, settings, strip, hour, features, href } = useWm()
  const [selected, setSelected] = useState<CameraStatus | null>(null)
  const [request, setRequest] = useState<string | null>(null)
  const [team, setTeam] = useState('Maintenance crew A')
  const [vehicles, setVehicles] = useState(2)
  const [checks, setChecks] = useState<boolean[]>(CHECKS.map(() => false))
  const [log, setLog] = useState<LogEntry[]>([])

  const camTrend = useMemo(() => {
    if (!selected) return []
    return strip.map((x, i) => ({ i, label: x.snap.time.slice(11, 16), vis: Math.max(5, x.snap.cameras.find(c => c.id === selected.id)?.visM ?? 20000) }))
  }, [selected, strip])

  if (!s) return null
  const t = settings.thresholds
  const night = (() => { const h = Number(s.time.slice(11, 13)); return h < 6 || h >= 19 })()
  const reqRoute = s.routes.find(r => r.id === request)

  function submit() {
    if (!reqRoute) return
    const outcome = reqRoute.decision === 'stop'
      ? `Blocked — visibility ${formatVis(reqRoute.minVisM)} < ${t.visStop} m`
      : reqRoute.decision === 'caution' ? 'Approved with conditions — convoy, lights, ≤ 20 km/h' : 'Approved'
    setLog(l => [{ id: Date.now(), route: reqRoute.name, team, vehicles, decision: reqRoute.decision, at: s!.time, outcome }, ...l])
    setRequest(null)
    setChecks(CHECKS.map(() => false))
  }

  return (
    <div className="space-y-5">
      {/* rule banner */}
      {features.journeys && <div className="rounded-3xl bg-[#0C2A1F] text-white p-5 flex flex-wrap items-center gap-5">
        <div className="flex items-center gap-3">
          <div className="w-11 h-11 rounded-2xl bg-[#00D15A]/15 flex items-center justify-center"><Truck className="w-5 h-5 text-[#00D15A]" /></div>
          <div>
            <p className="text-[15px] font-bold">Visibility-based journey control</p>
            <p className="text-[12px] text-white/60">Teams may not leave or enter site when visibility ahead is below the stop limit.</p>
          </div>
        </div>
        <div className="flex-1" />
        {([
          ['go', `GO ≥ ${t.visGo} m`, 'Normal driving'],
          ['caution', `CAUTION ${t.visStop}–${t.visGo} m`, 'Convoy · lights · ≤ 20 km/h'],
          ['stop', `STOP < ${t.visStop} m`, 'No vehicle movement'],
        ] as const).map(([d, a, b]) => (
          <div key={d} className="rounded-2xl bg-white/5 ring-1 ring-white/10 px-3.5 py-2">
            <p className="text-[12px] font-bold" style={{ color: DECISION_STYLE[d].hex }}>{a}</p>
            <p className="text-[10.5px] text-white/60">{b}</p>
          </div>
        ))}
        <Link href={href('/wm/settings')} className="text-[11px] text-white/60 hover:text-white flex items-center gap-1"><Settings className="w-3.5 h-3.5" /> Limits</Link>
      </div>}

      {/* routes */}
      {features.journeys && <div className="grid grid-cols-1 md:grid-cols-2 2xl:grid-cols-5 gap-4">
        {s.routes.map(r => {
          const def = ROUTES.find(x => x.id === r.id)!
          return (
            <div key={r.id} className={cn('bg-white rounded-3xl border p-4 flex flex-col gap-3 shadow-sm',
              r.decision === 'stop' ? 'border-red-200 ring-2 ring-red-100' : r.decision === 'caution' ? 'border-amber-200' : 'border-slate-100')}>
              <div className="flex items-start justify-between gap-2">
                <div className="min-w-0">
                  <p className="text-[10px] font-bold text-gray-400 uppercase tracking-wide flex items-center gap-1"><RouteIcon className="w-3 h-3" />{r.id} · {r.km} km</p>
                  <p className="text-[14px] font-bold text-gray-900 leading-tight">{r.name}</p>
                  <p className="text-[11px] text-gray-400">{r.from} → {r.to}</p>
                </div>
                <DecisionPill d={r.decision} />
              </div>
              <div className="flex items-end justify-between">
                <div>
                  <p className="text-[10px] text-gray-400 uppercase font-semibold">Lowest visibility</p>
                  <p className="text-2xl font-bold" style={{ color: DECISION_STYLE[r.decision].hex }}>{formatVis(r.minVisM)}</p>
                  <p className="text-[10.5px] text-gray-400">{r.minVisM < 10000 ? `at ${r.limiting}` : 'all points clear'}</p>
                </div>
                {r.decision !== 'go' && (
                  <p className="text-[11px] text-gray-500 flex items-center gap-1"><Clock className="w-3.5 h-3.5" />{r.clearsInH ? `GO in ~${r.clearsInH} h` : 'no clearance in window'}</p>
                )}
              </div>
              {(() => {
                const c = s.cameras.find(x => x.id === def.cameras[0])!
                return (
                  <button onClick={() => setSelected(c)} className="block w-full text-left">
                    <CameraFeed cam={c} url={settings.cameraUrls[c.id]} time={s.time} night={night} mini className="!rounded-xl" />
                    {def.cameras.length > 1 && <p className="text-[10px] text-gray-400 mt-1">+{def.cameras.length - 1} more camera on this route</p>}
                  </button>
                )
              })()}
              <button onClick={() => setRequest(r.id)}
                className={cn('mt-auto h-9 rounded-xl text-[12px] font-bold flex items-center justify-center gap-1.5',
                  r.decision === 'stop' ? 'bg-red-50 text-red-600' : 'bg-[#0C2A1F] text-white hover:bg-[#123d2d]')}>
                {r.decision === 'stop' ? <><Ban className="w-3.5 h-3.5" /> Departure blocked</> : <><Truck className="w-3.5 h-3.5" /> Request departure</>}
              </button>
            </div>
          )
        })}
      </div>}

      {/* CCTV wall */}
      <Card tone="mint" title={<span className="flex items-center gap-2"><Video className="w-4 h-4" /> {features.journeys ? 'CCTV wall — roads & fields' : 'Cameras · Honeywell DVM'} <OptionTag k="cctv" /></span>}
        subtitle={features.journeys ? 'Click a camera to enlarge. Stream sources are managed in Settings.' : 'Selected outdoor cameras, view-only through Honeywell DVM. Click a camera to enlarge; sources are set in Settings.'}
        action={features.ai && <button onClick={() => askWm('Look at the camera visibility readings: which roads are passable right now and which should stay closed?')} className="text-[12px] font-semibold text-[#00A847] flex items-center gap-1"><Sparkles className="w-3.5 h-3.5" /> Ask AI</button>}>
        <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-3">
          {s.cameras.map(c => (
            <CameraFeed key={c.id} cam={c} url={settings.cameraUrls[c.id]} time={s.time} night={night} onClick={() => setSelected(c)} />
          ))}
        </div>
      </Card>

      {/* journey log */}
      {features.journeys && <Card title="Journey log" subtitle="Departure requests this shift">
        {log.length === 0 ? <p className="text-[12px] text-gray-400">No requests yet. Use “Request departure” on a route.</p> : (
          <div className="overflow-x-auto">
            <table className="w-full text-[12px]">
              <thead><tr className="text-left text-gray-400 text-[10px] uppercase"><th className="py-2">Time</th><th>Route</th><th>Team</th><th>Vehicles</th><th>Decision</th><th>Outcome</th></tr></thead>
              <tbody>{log.map(e => (
                <tr key={e.id} className="border-t border-slate-100"><td className="py-2 tabular-nums">{timeLabel(e.at)}</td><td>{e.route}</td><td>{e.team}</td><td>{e.vehicles}</td><td><DecisionPill d={e.decision} /></td><td className="text-gray-600">{e.outcome}</td></tr>
              ))}</tbody>
            </table>
          </div>
        )}
      </Card>}

      {/* camera modal */}
      {selected && (() => {
        const live = s.cameras.find(c => c.id === selected.id) ?? selected
        const meta = CAMERAS.find(c => c.id === selected.id)!
        return (
          <div className="fixed inset-0 z-[60] bg-black/70 flex items-center justify-center p-4" onClick={() => setSelected(null)}>
            <div className="bg-white rounded-3xl w-full max-w-4xl overflow-hidden" onClick={e => e.stopPropagation()}>
              <div className="relative"><CameraFeed cam={live} url={settings.cameraUrls[live.id]} time={s.time} night={night} large className="!rounded-none" />
                <button onClick={() => setSelected(null)} className="absolute top-3 right-3 w-9 h-9 rounded-full bg-black/50 text-white flex items-center justify-center" aria-label="Close"><X className="w-4 h-4" /></button>
              </div>
              <div className="p-5 grid md:grid-cols-[1fr_1.4fr] gap-5">
                <div className="space-y-1.5 text-[12px]">
                  <p className="text-[15px] font-bold text-gray-900">{meta.name}</p>
                  <p className="text-gray-500">Route {meta.route} · {meta.facing} · {Math.hypot(meta.eastKm, meta.northKm).toFixed(1)} km from plant</p>
                  {features.journeys ? <>
                  <p>Visibility <b>{formatVis(live.visM)}</b> · dust <b>{live.dust.toLocaleString()} µg/m³</b></p>
                  <DecisionPill d={live.decision} />
                  </> : <p className="text-gray-500">Source: Honeywell DVM · view-only. Recording stays in DVM.</p>}
                  {features.ai && <button onClick={() => { askWm(`Camera ${meta.id} (${meta.name}) shows ${formatVis(live.visM)}. Can a convoy pass here now, and when will it improve?`); setSelected(null) }}
                    className="mt-2 flex items-center gap-1.5 text-[12px] font-bold text-[#0C2A1F] bg-[#00D15A]/15 rounded-xl px-3 py-2"><Sparkles className="w-3.5 h-3.5" /> Ask AI about this road</button>}
                </div>
                {features.journeys && <div className="h-[150px]">
                  <p className="text-[10px] uppercase font-semibold text-gray-400 mb-1">Visibility at this camera over the timeline</p>
                  <ResponsiveContainer width="100%" height="90%">
                    <AreaChart data={camTrend} margin={{ left: -18, right: 6, top: 4 }}>
                      <XAxis dataKey="label" tick={{ fontSize: 9, fill: '#9CA3AF' }} interval={5} />
                      <YAxis scale="log" domain={[5, 20000]} ticks={[10, 100, 1000, 10000]} tick={{ fontSize: 9, fill: '#9CA3AF' }} />
                      <Tooltip formatter={(v: unknown) => formatVis(Number(v))} contentStyle={{ borderRadius: 10, fontSize: 11 }} />
                      <ReferenceLine y={t.visStop} stroke="#EF4444" strokeDasharray="3 3" />
                      <ReferenceLine y={t.visGo} stroke="#F59E0B" strokeDasharray="3 3" />
                      <ReferenceLine x={camTrend[hour]?.label} stroke="#0C2A1F" />
                      <Area dataKey="vis" stroke="#B8844F" fill="#E8C98F" type="monotone" />
                    </AreaChart>
                  </ResponsiveContainer>
                </div>}
              </div>
            </div>
          </div>
        )
      })()}

      {/* departure modal */}
      {reqRoute && (
        <div className="fixed inset-0 z-[60] bg-black/60 flex items-center justify-center p-4" onClick={() => setRequest(null)}>
          <div className="bg-white rounded-3xl w-full max-w-md p-6" onClick={e => e.stopPropagation()}>
            <div className="flex items-start justify-between">
              <div>
                <p className="text-[11px] uppercase font-bold text-gray-400">Departure request</p>
                <p className="text-[17px] font-bold text-gray-900">{reqRoute.name}</p>
                <p className="text-[12px] text-gray-500">{reqRoute.from} → {reqRoute.to} · {timeLabel(s.time)}</p>
              </div>
              <DecisionPill d={reqRoute.decision} />
            </div>
            <div className={cn('mt-4 rounded-2xl px-4 py-3 text-[12px]', reqRoute.decision === 'stop' ? 'bg-red-50 text-red-700' : reqRoute.decision === 'caution' ? 'bg-amber-50 text-amber-800' : 'bg-emerald-50 text-emerald-800')}>
              {reqRoute.decision === 'stop'
                ? <>Visibility <b>{formatVis(reqRoute.minVisM)}</b> at {reqRoute.limiting} is below {t.visStop} m. Departure is not permitted{reqRoute.clearsInH ? ` — forecast GO in ~${reqRoute.clearsInH} h` : ''}.</>
                : reqRoute.decision === 'caution'
                  ? <>Visibility <b>{formatVis(reqRoute.minVisM)}</b>. Convoy only, headlights & hazards on, max 20 km/h, radio check-in every 15 min.</>
                  : <>Visibility <b>{formatVis(reqRoute.minVisM)}</b>. Normal journey rules apply.</>}
            </div>
            {reqRoute.decision !== 'stop' && (
              <div className="mt-4 space-y-3">
                <div className="grid grid-cols-[1fr_90px] gap-2">
                  <label className="text-[11px] font-semibold text-gray-600">Team<input value={team} onChange={e => setTeam(e.target.value)} className="mt-1 w-full h-9 rounded-xl border border-gray-200 px-3 text-[13px]" /></label>
                  <label className="text-[11px] font-semibold text-gray-600">Vehicles<input type="number" min={1} max={10} value={vehicles} onChange={e => setVehicles(Number(e.target.value))} className="mt-1 w-full h-9 rounded-xl border border-gray-200 px-3 text-[13px]" /></label>
                </div>
                <div className="space-y-1.5">
                  {CHECKS.map((c, i) => (
                    <label key={c} className="flex items-start gap-2 text-[12px] text-gray-700">
                      <input type="checkbox" checked={checks[i]} onChange={e => setChecks(v => v.map((x, j) => (j === i ? e.target.checked : x)))} className="mt-0.5 accent-[#00D15A]" />{c}
                    </label>
                  ))}
                </div>
              </div>
            )}
            <div className="mt-5 flex gap-2">
              <button onClick={() => setRequest(null)} className="flex-1 h-10 rounded-xl bg-slate-100 text-[13px] font-semibold">Cancel</button>
              {reqRoute.decision === 'stop'
                ? <button onClick={submit} className="flex-1 h-10 rounded-xl bg-red-600 text-white text-[13px] font-bold">Log blocked request</button>
                : <button onClick={submit} disabled={!checks.every(Boolean) || (reqRoute.decision === 'caution' && vehicles < 2)}
                    className="flex-1 h-10 rounded-xl bg-[#00D15A] text-[#0C2A1F] text-[13px] font-bold disabled:opacity-40 flex items-center justify-center gap-1.5"><CircleCheck className="w-4 h-4" /> Approve departure</button>}
            </div>
            {reqRoute.decision === 'caution' && vehicles < 2 && <p className="mt-2 text-[11px] text-amber-700">CAUTION requires a convoy of at least 2 vehicles.</p>}
          </div>
        </div>
      )}
    </div>
  )
}
