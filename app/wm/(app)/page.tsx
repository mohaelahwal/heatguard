'use client'

import dynamic from 'next/dynamic'
import Link from 'next/link'
import { useEffect, useRef, useState } from 'react'
import {
  Box, Map as MapIcon, Play, Eye, CloudFog, Wind, Thermometer, RadioTower, Siren, Sparkles,
  ShieldAlert, ArrowUp, ChevronRight, RotateCw, Video, Droplets, Megaphone, DoorClosed,
} from 'lucide-react'
import { ResponsiveContainer, ComposedChart, Area, Line, XAxis, YAxis, Tooltip, ReferenceLine, CartesianGrid } from 'recharts'
import { cn } from '@/lib/utils'
import { useWm, MODE_LABEL } from '@/lib/wm/context'
import { SITE, DEFAULT_ZONE_CONTROLS, type TwlZone } from '@/lib/wm/config'
import { compass, formatVis } from '@/lib/wm/physics'
import { Card, DecisionPill, OptionTag, SeverityPill, Timeline, ZonePill, DECISION_STYLE, stripLabel, timeLabel } from '@/components/wm/ui'
import { CameraFeed } from '@/components/wm/camera-feed'
import { askWm } from '@/components/wm/ai-dock'
import { RouteCctvModal } from '@/components/wm/route-cctv'

const PlantScene = dynamic(() => import('@/components/wm/plant-scene'), { ssr: false })
const RegionMap = dynamic(() => import('@/components/wm/region-map'), { ssr: false })

type View = 'intro' | 'twin' | 'region'

function Glass({ className, children }: { className?: string; children: React.ReactNode }) {
  return <div className={cn('rounded-2xl bg-[#0C2A1F]/70 backdrop-blur-md ring-1 ring-white/10 text-white shadow-xl', className)}>{children}</div>
}

function Kpi({ icon: Icon, label, value, sub, tone }: { icon: React.ElementType; label: string; value: React.ReactNode; sub?: React.ReactNode; tone?: string }) {
  return (
    // compact on short screens (13" laptops) so the column never runs under the timeline
    <Glass className="px-3.5 py-3 w-[200px] [@media(max-height:880px)]:py-2 [@media(max-height:880px)]:px-3">
      <div className="flex items-center gap-1.5 text-[10px] uppercase tracking-wider text-white/60 font-semibold"><Icon className="w-3.5 h-3.5" />{label}</div>
      <p className="text-[22px] font-bold leading-tight mt-1 [@media(max-height:880px)]:text-[18px] [@media(max-height:880px)]:mt-0.5" style={tone ? { color: tone } : undefined}>{value}</p>
      {sub && <div className="text-[10.5px] text-white/60 mt-0.5 [@media(max-height:880px)]:mt-0 [@media(max-height:880px)]:text-[10px]">{sub}</div>}
    </Glass>
  )
}

export default function CommandCenter() {
  const { snapshot: s, mode, hour, strip, settings, features, href } = useWm()
  const [view, setView] = useState<View>('twin')
  const [introKey, setIntroKey] = useState(0)
  const [showH2S, setShowH2S] = useState(false)
  const [cctvRoute, setCctvRoute] = useState<string | null>(null)
  const [mapIntroKey, setMapIntroKey] = useState(0)
  // map stays mounted (fading out) for a moment after the intro so the twin dissolves in underneath
  const [leaving, setLeaving] = useState(false)
  // the twin is mounted under the map shortly before hand-off so it is already rendered (no blank frame)
  const [prewarm, setPrewarm] = useState(false)

  // play the cinematic intro once per browser session
  useEffect(() => {
    let seen = false
    try { seen = sessionStorage.getItem('wm:intro') === '1' } catch { /* ignore */ }
    if (!seen) setView('intro')
  }, [])

  useEffect(() => {
    if (view !== 'intro') return
    setPrewarm(false)
    const t = setTimeout(() => setPrewarm(true), 4500)
    return () => clearTimeout(t)
  }, [view, mapIntroKey])

  const viewRef = useRef(view)
  viewRef.current = view
  function introDone() {
    if (viewRef.current !== 'intro') return // skip button + timer can both fire
    viewRef.current = 'twin'
    try { sessionStorage.setItem('wm:intro', '1') } catch { /* ignore */ }
    setPrewarm(true)
    setIntroKey(k => k + 1) // restarts the twin's camera glide
    setLeaving(true)
    setView('twin')
    setTimeout(() => setLeaving(false), 900)
  }
  function replayIntro() { setView('intro'); setMapIntroKey(k => k + 1) }

  if (!s) {
    return <div className="h-[calc(100vh-56px)] bg-[#0C2A1F] flex items-center justify-center text-white/70 text-sm">Loading site conditions…</div>
  }

  const routeStops = s.routes.filter(r => r.decision === 'stop').length
  const visDecision = s.plant.minVisM < settings.thresholds.visStop ? 'stop' : s.plant.minVisM < settings.thresholds.visGo ? 'caution' : 'go'
  const night = (() => { const h = Number(s.time.slice(11, 13)); return h < 6 || h >= 19 })()
  const chart = strip.map((x, i) => ({
    i, label: x.snap.time.slice(11, 16),
    vis: Math.max(5, x.snap.plant.minVisM),
    ta: x.snap.plant.ta,
    twl: x.snap.plant.minTwl,
    dust: x.snap.plant.maxDust,
  }))

  return (
    <div>
      {cctvRoute && <RouteCctvModal routeId={cctvRoute} onClose={() => setCctvRoute(null)} />}
      {/* ─── HERO ─────────────────────────────────────────────── */}
      <section className="relative h-[calc(100vh-56px)] min-h-[640px] bg-[#0C2A1F] overflow-hidden">
        {(view === 'twin' || (view === 'intro' && prewarm)) && (
          // hidden (but still rendering) while pre-warming, so its labels don't show over the map
          <div className={cn('absolute inset-0', view === 'intro' && 'invisible')}>
            <PlantScene snap={s} introKey={introKey} showH2S={showH2S} autoRotate={false} features={features} />
          </div>
        )}
        {(view === 'intro' || view === 'region' || leaving) && (
          // above the twin's labels and the overlay cards while it dissolves away
          <div className={cn('absolute inset-0 transition-opacity', view === 'region' ? 'z-10' : 'z-[35]',
            'duration-[850ms] ease-out', leaving ? 'opacity-0 pointer-events-none' : 'opacity-100')}>
            <RegionMap snap={s} intro={view === 'intro' || leaving} introKey={mapIntroKey} onIntroDone={introDone} interactive={view === 'region'} />
          </div>
        )}

        {view === 'intro' ? (
          <button onClick={introDone} className="absolute z-40 bottom-6 right-6 text-[12px] font-semibold text-white/80 hover:text-white bg-white/10 hover:bg-white/20 rounded-full px-4 py-2 backdrop-blur">
            Skip intro →
          </button>
        ) : (
          <>
            {/* top bar */}
            <div className="absolute z-30 top-4 left-4 right-4 flex flex-wrap items-start gap-3 pointer-events-none">
              <Glass className="px-4 py-3 pointer-events-auto wm-fade-up">
                <p className="text-[10px] uppercase tracking-[0.25em] text-[#00D15A] font-bold">Heatguard Weather Monitoring</p>
                <p className="text-[17px] font-bold leading-tight mt-0.5">{SITE.name}</p>
                <p className="text-[11px] text-white/60">{SITE.region} · {timeLabel(s.time)} site time</p>
              </Glass>
              {s.storm && (
                <Glass className={cn('px-4 py-3 pointer-events-auto wm-fade-up', s.storm.phase === 'impact' && 'ring-red-400/60')}>
                  <p className="text-[10px] uppercase tracking-wider text-amber-300 font-bold flex items-center gap-1.5"><CloudFog className="w-3.5 h-3.5" /> Shamal dust storm</p>
                  <p className="text-[14px] font-bold mt-0.5">{s.storm.label}</p>
                  <p className="text-[10.5px] text-white/60">Front from NW at 38 km/h</p>
                </Glass>
              )}
              <div className="flex-1" />
              <div className="flex items-center gap-2 pointer-events-auto">
                <Glass className="p-1 flex">
                  {([['twin', Box, 'Digital Twin'], ['region', MapIcon, 'Region']] as const).map(([v, Icon, label]) => (
                    <button key={v} onClick={() => setView(v)} className={cn('flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-[11px] font-semibold', view === v ? 'bg-[#00D15A] text-[#0C2A1F]' : 'text-white/70 hover:text-white')}>
                      <Icon className="w-3.5 h-3.5" />{label}
                      {v === 'twin' && <OptionTag k="twin" short dark={view !== v} className="ml-0.5 !text-[8px] !px-1" />}
                    </button>
                  ))}
                  <button onClick={replayIntro} className="flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-[11px] font-semibold text-white/70 hover:text-white" title="Replay intro">
                    <Play className="w-3.5 h-3.5" />Intro
                  </button>
                </Glass>
                {view === 'twin' && features.h2sDrill && (
                  <button onClick={() => setShowH2S(v => !v)} className={cn('flex items-center gap-1.5 px-3 py-2 rounded-2xl text-[11px] font-bold ring-1 backdrop-blur', showH2S ? 'bg-[#C8E03A] text-[#0C2A1F] ring-[#C8E03A]' : 'bg-[#0C2A1F]/70 text-white ring-white/10')}>
                    <ShieldAlert className="w-3.5 h-3.5" /> H2S drill
                  </button>
                )}
              </div>
            </div>

            {/* KPI column */}
            <div className="absolute z-30 left-4 top-28 hidden md:flex flex-col gap-2.5 pointer-events-none [@media(max-height:880px)]:gap-1.5 [@media(max-height:880px)]:top-[104px]">
              {features.dustStorm ? (<>
              <Kpi icon={Eye} label="Min visibility" value={formatVis(s.plant.minVisM)} tone={DECISION_STYLE[visDecision].hex}
                sub={<>Journeys: {routeStops ? <b className="text-red-300">{routeStops} STOP</b> : <b className="text-emerald-300">no stops</b>}</>} />
              <Kpi icon={CloudFog} label="Airborne dust" value={<>{s.plant.maxDust.toLocaleString()}<span className="text-[11px] text-white/50 ml-1">µg/m³</span></>}
                tone={s.plant.maxDust >= settings.thresholds.dustStop ? '#F87171' : s.plant.maxDust >= settings.thresholds.dustCaution ? '#FBBF24' : undefined} />
              </>) : (
                <Kpi icon={Droplets} label="Air temp · humidity" value={<>{s.plant.ta}<span className="text-[13px] text-white/50 ml-0.5">°C · {s.plant.rh}%</span></>}
                  sub="Main plant average · from the DCS" />
              )}
              <Kpi icon={Wind} label="Wind · gusts" value={<span className="flex items-center gap-2">{s.plant.windKmh}<span className="text-[13px] text-white/50">/ {s.plant.gustKmh} km/h</span>
                <ArrowUp className="w-5 h-5 text-[#00D15A]" style={{ transform: `rotate(${s.plant.windDir + 180}deg)` }} /></span>}
                sub={`From ${compass(s.plant.windDir)} · crane limit ${settings.thresholds.craneGustStop} km/h`}
                tone={s.plant.gustKmh >= settings.thresholds.craneGustStop ? '#F87171' : undefined} />
              <Kpi icon={Thermometer} label="Worst TWL" value={<>{s.plant.minTwl}<span className="text-[11px] text-white/50 ml-1">W/m²</span></>}
                tone={DEFAULT_ZONE_CONTROLS[s.plant.worstZone].color} sub={`${DEFAULT_ZONE_CONTROLS[s.plant.worstZone].label} · Ta ${s.plant.ta}°C`} />
              <Kpi icon={RadioTower} label="Stations" value={`${s.plant.online}/${s.plant.total}`} sub={s.plant.total - s.plant.online ? `${s.plant.total - s.plant.online} offline (comms)` : "all reporting"} />
            </div>

            {/* Journey board */}
            {features.journeys && <Glass className="absolute z-30 right-4 top-28 w-[300px] hidden lg:block p-3.5">
              <div className="flex items-center justify-between mb-2">
                <p className="text-[11px] uppercase tracking-wider text-white/60 font-bold">Journey decisions</p>
                <Link href={href('/wm/journeys')} className="text-[11px] text-[#00D15A] font-semibold flex items-center">CCTV <ChevronRight className="w-3 h-3" /></Link>
              </div>
              <div className="space-y-1.5">
                {s.routes.map(r => (
                  <button key={r.id} onClick={() => setCctvRoute(r.id)} title="View route camera"
                    className="group w-full text-left flex items-center gap-2 rounded-xl bg-white/5 hover:bg-white/10 px-2.5 py-2 transition-colors">
                    <div className="flex-1 min-w-0">
                      <p className="text-[12px] font-semibold truncate">{r.name}</p>
                      <p className="text-[10px] text-white/50 flex items-center gap-1">
                        <Video className="w-3 h-3 text-white/40 group-hover:text-[#00D15A]" />
                        vis {formatVis(r.minVisM)}{r.clearsInH ? ` · clears ~${r.clearsInH} h` : ''}
                      </p>
                    </div>
                    <DecisionPill d={r.decision} />
                  </button>
                ))}
              </div>
              {features.ai && <button onClick={() => askWm('Which journeys can go now, which must wait, and when will they clear?')}
                className="mt-3 w-full flex items-center justify-center gap-1.5 text-[11px] font-bold text-[#0C2A1F] bg-[#00D15A] rounded-xl py-2">
                <Sparkles className="w-3.5 h-3.5" /> Ask AI for a journey plan
              </button>}
            </Glass>}

            {/* Safety actions (journeys out of scope) */}
            {!features.journeys && (
              <Glass className="absolute z-30 right-4 top-28 w-[300px] hidden lg:block p-3.5">
                <div className="flex items-center justify-between mb-2">
                  <p className="text-[11px] uppercase tracking-wider text-white/60 font-bold">Safety actions</p>
                  <Link href={href('/wm/alerts')} className="text-[11px] text-[#00D15A] font-semibold flex items-center">Alerts &amp; PAGA <ChevronRight className="w-3 h-3" /></Link>
                </div>
                <p className="text-[10px] uppercase tracking-wider text-white/45 font-semibold mb-1">Stations by TWL zone</p>
                <div className="grid grid-cols-2 gap-1.5 mb-2.5">
                  {(Object.keys(DEFAULT_ZONE_CONTROLS) as TwlZone[]).map(z => {
                    const n = s.stations.filter(st => !st.stale && st.zone === z).length
                    return (
                      <div key={z} className="flex items-center gap-1.5 rounded-lg bg-white/5 px-2 py-1.5">
                        <span className="w-2 h-2 rounded-full shrink-0" style={{ background: DEFAULT_ZONE_CONTROLS[z].color }} />
                        <span className="text-[10.5px] text-white/70 truncate flex-1">{DEFAULT_ZONE_CONTROLS[z].label}</span>
                        <span className="text-[12px] font-bold">{n}</span>
                      </div>
                    )
                  })}
                </div>
                {(() => {
                  const held = s.alerts.find(a => a.access?.target === 'Red Zone boom barrier')
                  const paga = s.alerts.filter(a => a.paga)
                  return (
                    <div className="space-y-1.5">
                      <div className="flex items-center gap-2 rounded-xl bg-white/5 px-2.5 py-2">
                        <DoorClosed className="w-4 h-4 text-white/60 shrink-0" />
                        <div className="flex-1 min-w-0">
                          <p className="text-[12px] font-semibold">Red Zone boom barrier</p>
                          <p className="text-[10px] text-white/50 truncate">{held ? 'Entry for heat-stress permit holders' : 'Normal access'} · EBI R600</p>
                        </div>
                        <span className={cn('text-[10px] font-bold px-2 py-0.5 rounded-full', held ? 'bg-red-500/90 text-white' : 'bg-emerald-400/90 text-[#0C2A1F]')}>{held ? 'RESTRICT' : 'OPEN'}</span>
                      </div>
                      <div className="flex items-center gap-2 rounded-xl bg-white/5 px-2.5 py-2">
                        <Megaphone className="w-4 h-4 text-white/60 shrink-0" />
                        <div className="flex-1 min-w-0">
                          <p className="text-[12px] font-semibold">PAGA · Tyco ACE 100</p>
                          <p className="text-[10px] text-white/50 truncate">{paga.length ? `${paga.length} announcement${paga.length > 1 ? 's' : ''} suggested` : 'No announcement needed'}</p>
                        </div>
                        <span className={cn('text-[10px] font-bold px-2 py-0.5 rounded-full', paga.length ? 'bg-amber-400/90 text-[#0C2A1F]' : 'bg-white/15 text-white/80')}>{paga.length || '—'}</span>
                      </div>
                    </div>
                  )
                })()}
                <Link href={href('/wm/alerts')} className="mt-3 w-full flex items-center justify-center gap-1.5 text-[11px] font-bold text-[#0C2A1F] bg-[#00D15A] rounded-xl py-2">
                  <Siren className="w-3.5 h-3.5" /> Review alerts and approve actions
                </Link>
              </Glass>
            )}

            {/* Timeline */}
            <Glass className="absolute z-30 left-4 right-4 bottom-4 lg:right-[340px] px-4 py-3">
              <div className="flex items-center justify-between mb-1">
                <p className="text-[10px] uppercase tracking-wider text-white/60 font-bold">{mode === 'live' ? (features.journeys ? '7-day forecast · pick a day, drag through the hours' : '7-day outlook · pick a day, drag through the hours') : `${MODE_LABEL[mode]} · drag to move through time`}</p>
                <div className="hidden sm:flex items-center gap-3 text-[10px] text-white/60">
                  {(['go', 'caution', 'stop'] as const).map(d => <span key={d} className="flex items-center gap-1"><span className="w-2 h-2 rounded-sm" style={{ background: DECISION_STYLE[d].hex }} />{stripLabel(features)[d]}</span>)}
                </div>
              </div>
              <Timeline dark />
            </Glass>
          </>
        )}
      </section>

      {/* ─── BELOW THE FOLD ───────────────────────────────────── */}
      <div className="p-4 lg:p-6 grid grid-cols-1 xl:grid-cols-12 gap-5">
        <Card className="xl:col-span-7" title="Outlook" subtitle={`${features.dustStorm ? 'Min visibility' : 'Air temperature'} and worst TWL · 7 days · marker = selected time`}>
          <div className="h-[240px]">
            <ResponsiveContainer width="100%" height="100%">
              <ComposedChart data={chart} margin={{ top: 5, right: 10, left: -10, bottom: 0 }}>
                <CartesianGrid stroke="#EEF2F0" vertical={false} />
                <XAxis dataKey="label" tick={{ fontSize: 10, fill: '#9CA3AF' }} interval={Math.ceil(chart.length / 12)} />
                {features.dustStorm ? <YAxis yAxisId="vis" scale="log" domain={[5, 20000]} ticks={[10, 100, 1000, 10000]} tick={{ fontSize: 10, fill: '#9CA3AF' }} tickFormatter={v => (v >= 1000 ? `${v / 1000}k` : String(v))} />
                  : <YAxis yAxisId="vis" domain={['dataMin - 2', 'dataMax + 2']} tick={{ fontSize: 10, fill: '#9CA3AF' }} tickFormatter={v => `${Math.round(v)}°`} />}
                <YAxis yAxisId="twl" orientation="right" domain={[60, 380]} tick={{ fontSize: 10, fill: '#9CA3AF' }} />
                <Tooltip contentStyle={{ borderRadius: 12, fontSize: 12 }} formatter={(v: unknown, n: unknown) => (n === 'vis' ? [formatVis(Number(v)), 'Min visibility'] : n === 'ta' ? [`${v} °C`, 'Air temperature'] : [`${v} W/m²`, 'Worst TWL'])} />
                {features.dustStorm && <ReferenceLine yAxisId="vis" y={settings.thresholds.visStop} stroke="#EF4444" strokeDasharray="4 3" />}
                {features.dustStorm && <ReferenceLine yAxisId="vis" y={settings.thresholds.visGo} stroke="#F59E0B" strokeDasharray="4 3" />}
                <ReferenceLine yAxisId="vis" x={chart[hour]?.label} stroke="#0C2A1F" />
                {features.dustStorm
                  ? <Area yAxisId="vis" dataKey="vis" stroke="#B8844F" fill="#E8C98F" fillOpacity={0.5} type="monotone" />
                  : <Area yAxisId="vis" dataKey="ta" stroke="#B8844F" fill="#E8C98F" fillOpacity={0.35} type="monotone" />}
                <Line yAxisId="twl" dataKey="twl" stroke="#00D15A" strokeWidth={2} dot={false} type="monotone" />
              </ComposedChart>
            </ResponsiveContainer>
          </div>
        </Card>

        <Card className="xl:col-span-5" title="Active alerts" subtitle={`${s.alerts.length} active · ${timeLabel(s.time)}`}
          action={<Link href={href('/wm/alerts')} className="text-[12px] font-semibold text-[#00A847]">PAGA & actions →</Link>}>
          <div className="space-y-2 max-h-[240px] overflow-y-auto pr-1">
            {s.alerts.length === 0 && <p className="text-[12px] text-gray-400">No active alerts.</p>}
            {s.alerts.slice(0, 8).map(a => (
              <div key={a.id} className="flex items-start gap-2.5 rounded-xl bg-slate-50 px-3 py-2">
                <Siren className={cn('w-4 h-4 mt-0.5 shrink-0', a.severity === 'critical' ? 'text-red-500' : 'text-amber-500')} />
                <div className="flex-1 min-w-0">
                  <p className="text-[12px] font-semibold text-gray-900 truncate">{a.title}</p>
                  <p className="text-[11px] text-gray-500 line-clamp-2">{a.detail}</p>
                </div>
                <SeverityPill s={a.severity} />
              </div>
            ))}
          </div>
        </Card>

        <Card className="xl:col-span-8" title={features.journeys ? 'Road & field cameras' : <span className="flex items-center gap-2">Cameras · Honeywell DVM <OptionTag k="cctv" /></span>} subtitle={features.journeys ? 'Visibility check before departure' : 'Selected outdoor cameras, view-only'}
          action={<Link href={href('/wm/journeys')} className="text-[12px] font-semibold text-[#00A847]">All 8 cameras →</Link>}>
          <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
            {s.cameras.slice(0, 4).map(c => (
              <Link key={c.id} href={href('/wm/journeys')}><CameraFeed cam={c} url={settings.cameraUrls[c.id]} time={s.time} night={night} /></Link>
            ))}
          </div>
        </Card>

        <Card className="xl:col-span-4" title="Heat stress by station" subtitle="Thermal Work Limit (W/m²)"
          action={<Link href={href('/wm/twl')} className="text-[12px] font-semibold text-[#00A847]">TWL →</Link>}>
          <div className="grid grid-cols-2 gap-1.5">
            {s.stations.map(st => (
              <div key={st.id} className="flex items-center justify-between rounded-xl bg-slate-50 px-2.5 py-1.5">
                <span className="text-[11px] font-bold text-gray-800">{st.id}</span>
                {st.stale ? <span className="text-[10px] text-gray-400">offline</span> : <span className="flex items-center gap-1.5 text-[11px] text-gray-600">{st.twl}<ZonePill zone={st.zone} className="!px-1.5" /></span>}
              </div>
            ))}
          </div>
          {features.ai && <button onClick={() => askWm('Summarise the heat-stress situation and the controls supervisors must apply now.')}
            className="mt-3 w-full flex items-center justify-center gap-1.5 text-[11px] font-bold text-[#0C2A1F] bg-[#00D15A]/15 hover:bg-[#00D15A]/25 rounded-xl py-2">
            <RotateCw className="w-3.5 h-3.5" /> Ask AI about heat controls
          </button>}
        </Card>
      </div>
    </div>
  )
}
