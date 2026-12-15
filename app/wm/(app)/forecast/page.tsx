'use client'

import { useEffect, useMemo, useState } from 'react'
import { ResponsiveContainer, ComposedChart, Line, Area, XAxis, YAxis, Tooltip, ReferenceArea, ReferenceLine, CartesianGrid } from 'recharts'
import { Sparkles, TrendingDown, History, Brain, Clock } from 'lucide-react'
import { cn } from '@/lib/utils'
import { useRouter } from 'next/navigation'
import { useWm } from '@/lib/wm/context'
import { computeSnapshot, type Snapshot } from '@/lib/wm/snapshot'
import { fetchHistory, type BaseHour } from '@/lib/wm/weather'
import { formatVis, ZONE_RANK } from '@/lib/wm/physics'
import { Card, SeverityPill, timeLabel } from '@/components/wm/ui'
import { askWm } from '@/components/wm/ai-dock'

interface Risk { title: string; from: string; to: string; peak: string; severity: 'critical' | 'warning' }

function riskWindows(snaps: Snapshot[], visStop: number, gustStop: number): Risk[] {
  const out: Risk[] = []
  const scan = (test: (s: Snapshot) => boolean, title: string, peak: (xs: Snapshot[]) => string, severity: Risk['severity']) => {
    let start = -1
    for (let i = 0; i <= snaps.length; i++) {
      const on = i < snaps.length && test(snaps[i])
      if (on && start < 0) start = i
      if (!on && start >= 0) {
        const seg = snaps.slice(start, i)
        out.push({ title, from: snaps[start].time, to: snaps[i - 1].time, peak: peak(seg), severity })
        start = -1
      }
    }
  }
  scan(s => s.plant.minVisM < visStop, 'Journeys STOP — visibility below limit', xs => `min ${formatVis(Math.min(...xs.map(x => x.plant.minVisM)))}`, 'critical')
  scan(s => s.plant.minVisM >= visStop && s.plant.minVisM < 1000, 'Reduced visibility (convoy rules)', xs => `min ${formatVis(Math.min(...xs.map(x => x.plant.minVisM)))}`, 'warning')
  scan(s => s.plant.gustKmh >= gustStop, 'Gusts above crane limit', xs => `max ${Math.max(...xs.map(x => x.plant.gustKmh))} km/h`, 'critical')
  scan(s => ZONE_RANK[s.plant.worstZone] >= 2, 'TWL Buffer / Withdrawal', xs => `min ${Math.min(...xs.map(x => x.plant.minTwl))} W/m²`, 'warning')
  return out.sort((a, b) => a.from.localeCompare(b.from))
}

function emerging(snaps: Snapshot[]): string[] {
  const notes: string[] = []
  for (let i = 3; i < snaps.length; i++) {
    const a = snaps[i - 3].plant, b = snaps[i].plant
    if (a.minVisM > 1000 && b.minVisM < a.minVisM * 0.2) { notes.push(`Rapid visibility drop by ${timeLabel(snaps[i].time)}: ${formatVis(a.minVisM)} → ${formatVis(b.minVisM)} in 3 h`); break }
  }
  for (let i = 3; i < snaps.length; i++) {
    const a = snaps[i - 3].plant, b = snaps[i].plant
    if (a.minTwl - b.minTwl >= 60) { notes.push(`TWL falling fast by ${timeLabel(snaps[i].time)}: ${a.minTwl} → ${b.minTwl} W/m² in 3 h`); break }
  }
  for (let i = 3; i < snaps.length; i++) {
    const a = snaps[i - 3].plant, b = snaps[i].plant
    if (b.gustKmh - a.gustKmh >= 25) { notes.push(`Gust front by ${timeLabel(snaps[i].time)}: ${a.gustKmh} → ${b.gustKmh} km/h`); break }
  }
  return notes
}

function ForecastPageInner() {
  const { strip, settings, hour, mode } = useWm()
  const [hist, setHist] = useState<BaseHour[] | null>(null)
  const [histErr, setHistErr] = useState<string | null>(null)

  useEffect(() => { fetchHistory(7).then(setHist).catch(e => setHistErr(String(e?.message ?? e))) }, [])

  const snaps = strip.map(x => x.snap)
  const data = snaps.map((s, i) => ({ i, label: `${s.time.slice(8, 10)} ${s.time.slice(11, 13)}h`, twl: s.plant.minTwl, vis: Math.max(5, s.plant.minVisM), gust: s.plant.gustKmh }))
  const risks = useMemo(() => riskWindows(snaps, settings.thresholds.visStop, settings.thresholds.craneGustStop), [snaps, settings.thresholds])
  const notes = useMemo(() => emerging(snaps), [snaps])

  const histData = useMemo(() => {
    if (!hist) return []
    return hist.map((_, i) => {
      const s = computeSnapshot(hist, i, 'live', settings.thresholds, settings.zones, false)
      return { label: `${s.time.slice(8, 10)}/${s.time.slice(5, 7)} ${s.time.slice(11, 13)}h`, twl: s.plant.minTwl, vis: Math.max(5, s.plant.minVisM), zone: s.plant.worstZone, dust: s.plant.maxDust }
    })
  }, [hist, settings.thresholds, settings.zones])
  const histStats = useMemo(() => {
    const z = { unrestricted: 0, acclimatisation: 0, buffer: 0, withdrawal: 0 } as Record<string, number>
    histData.forEach(d => { z[d.zone]++ })
    return { z, minVis: histData.length ? Math.min(...histData.map(d => d.vis)) : 0, maxDust: histData.length ? Math.max(...histData.map(d => d.dust)) : 0 }
  }, [histData])

  const zb = settings.zones

  return (
    <div className="space-y-5">
      <Card title="Predictive outlook" subtitle={`${mode === 'live' ? 'Next 7 days from the live forecast' : '7-day outlook'} · worst TWL (green) and lowest visibility (sand) across all stations`}
        action={<button onClick={() => askWm('Give me the predictive outlook: when do conditions get worse, how bad, and what should we prepare and when?')} className="text-[12px] font-semibold text-[#00A847] flex items-center gap-1"><Sparkles className="w-3.5 h-3.5" /> Ask AI</button>}>
        <div className="h-[320px]">
          <ResponsiveContainer width="100%" height="100%">
            <ComposedChart data={data} margin={{ left: -8, right: 8, top: 6 }}>
              <CartesianGrid stroke="#EEF2F0" vertical={false} />
              <XAxis dataKey="label" tick={{ fontSize: 10, fill: '#9CA3AF' }} interval={Math.ceil(data.length / 14)} />
              <YAxis yAxisId="twl" domain={[60, 380]} tick={{ fontSize: 10, fill: '#9CA3AF' }} />
              <YAxis yAxisId="vis" orientation="right" scale="log" domain={[5, 20000]} ticks={[10, 100, 1000, 10000]} tick={{ fontSize: 10, fill: '#9CA3AF' }} />
              <ReferenceArea yAxisId="twl" y1={60} y2={zb.buffer.min} fill="#EF4444" fillOpacity={0.06} />
              <ReferenceArea yAxisId="twl" y1={zb.buffer.min} y2={zb.acclimatisation.min} fill="#F97316" fillOpacity={0.06} />
              <ReferenceArea yAxisId="twl" y1={zb.acclimatisation.min} y2={zb.unrestricted.min} fill="#EAB308" fillOpacity={0.06} />
              <ReferenceLine yAxisId="vis" y={settings.thresholds.visStop} stroke="#EF4444" strokeDasharray="4 3" />
              <ReferenceLine yAxisId="twl" x={data[hour]?.label} stroke="#0C2A1F" />
              <Tooltip contentStyle={{ borderRadius: 10, fontSize: 11 }} formatter={(v: unknown, n: unknown) => (n === 'vis' ? [formatVis(Number(v)), 'Lowest visibility'] : n === 'twl' ? [`${v} W/m²`, 'Worst TWL'] : [`${v} km/h`, 'Max gust'])} />
              <Area yAxisId="vis" dataKey="vis" stroke="#B8844F" fill="#E8C98F" fillOpacity={0.45} type="monotone" />
              <Line yAxisId="twl" dataKey="twl" stroke="#00D15A" strokeWidth={2.5} dot={false} type="monotone" />
            </ComposedChart>
          </ResponsiveContainer>
        </div>
      </Card>

      <div className="grid xl:grid-cols-12 gap-5">
        <Card tone="mint" className="xl:col-span-7" title={<span className="flex items-center gap-2"><Clock className="w-4 h-4" /> Risk windows</span>} subtitle="Detected automatically from the forecast">
          {risks.length === 0 ? <p className="text-[12px] text-emerald-700">No restriction windows in this period.</p> : (
            <div className="space-y-2">
              {risks.map((r, i) => (
                <div key={i} className="flex items-center gap-3 rounded-xl bg-slate-50 px-3 py-2.5">
                  <SeverityPill s={r.severity} />
                  <div className="flex-1 min-w-0">
                    <p className="text-[12.5px] font-semibold text-gray-900">{r.title}</p>
                    <p className="text-[11px] text-gray-500">{timeLabel(r.from)} → {timeLabel(r.to)} · {r.peak}</p>
                  </div>
                </div>
              ))}
            </div>
          )}
        </Card>
        <Card className="xl:col-span-5" title={<span className="flex items-center gap-2"><TrendingDown className="w-4 h-4" /> Emerging risk signals</span>} subtitle="Rate-of-change detection (3-hour window)">
          {notes.length === 0 ? <p className="text-[12px] text-gray-400">No rapid deterioration detected.</p> : (
            <ul className="space-y-2">{notes.map(n => <li key={n} className="text-[12.5px] text-gray-800 rounded-xl bg-amber-50 px-3 py-2">{n}</li>)}</ul>
          )}
        </Card>
      </div>

      <Card title={<span className="flex items-center gap-2"><History className="w-4 h-4" /> Event replay · last 7 days</span>}
        subtitle="Site history — last 7 days">
        {histErr && <p className="text-[12px] text-red-600">History unavailable: {histErr}</p>}
        {!hist && !histErr && <p className="text-[12px] text-gray-400">Loading history…</p>}
        {hist && (
          <>
            <div className="grid grid-cols-2 md:grid-cols-6 gap-2 mb-4">
              {(['unrestricted', 'acclimatisation', 'buffer', 'withdrawal'] as const).map(z => (
                <div key={z} className="rounded-xl bg-slate-50 px-3 py-2">
                  <p className="text-[10px] uppercase font-semibold" style={{ color: zb[z].color }}>{zb[z].label}</p>
                  <p className="text-[16px] font-bold text-gray-900">{histStats.z[z]} h</p>
                </div>
              ))}
              <div className="rounded-xl bg-slate-50 px-3 py-2"><p className="text-[10px] uppercase font-semibold text-gray-400">Lowest vis.</p><p className="text-[16px] font-bold">{formatVis(histStats.minVis)}</p></div>
              <div className="rounded-xl bg-slate-50 px-3 py-2"><p className="text-[10px] uppercase font-semibold text-gray-400">Peak dust</p><p className="text-[16px] font-bold">{histStats.maxDust.toLocaleString()}</p></div>
            </div>
            <div className="h-[200px]">
              <ResponsiveContainer width="100%" height="100%">
                <ComposedChart data={histData} margin={{ left: -8, right: 8 }}>
                  <CartesianGrid stroke="#EEF2F0" vertical={false} />
                  <XAxis dataKey="label" tick={{ fontSize: 9, fill: '#9CA3AF' }} interval={23} />
                  <YAxis yAxisId="twl" domain={[60, 380]} tick={{ fontSize: 10, fill: '#9CA3AF' }} />
                  <YAxis yAxisId="vis" orientation="right" scale="log" domain={[5, 20000]} ticks={[10, 100, 1000, 10000]} tick={{ fontSize: 10, fill: '#9CA3AF' }} />
                  <Tooltip contentStyle={{ borderRadius: 10, fontSize: 11 }} />
                  <Area yAxisId="vis" dataKey="vis" stroke="#B8844F" fill="#E8C98F" fillOpacity={0.4} type="monotone" />
                  <Line yAxisId="twl" dataKey="twl" stroke="#00D15A" strokeWidth={2} dot={false} type="monotone" />
                </ComposedChart>
              </ResponsiveContainer>
            </div>
          </>
        )}
      </Card>

      <Card tone="mint" title={<span className="flex items-center gap-2"><Brain className="w-4 h-4" /> Predictive analytics — model card (D6)</span>}>
        <div className="grid md:grid-cols-2 xl:grid-cols-4 gap-4 text-[12px] text-gray-600 leading-relaxed">
          {[
            ['Methods', 'On-premises (no external route): 0–6 h nowcast from live station trends; up to 72 h from models trained on the site data the system stores from commissioning (gradient-boosted regression per station; there is no plant historian). Where ADNOC accepts a method to bring in forecast files, NWP (ECMWF/GFS) and CAMS dust extend the outlook to 7 days with station bias correction. This reference system uses NWP.'],
            ['Data required', 'Station values read from the DCS (1–10 min), stored on site from day one (≥ 1 summer before trained models go live), black-globe & visibility sensor data once installed, any past records ADNOC can share, incident & work-stoppage logs for validation, CCTV-derived visibility labels.'],
            ['Outputs', 'Hourly TWL zone per station (7 days), journey GO/CAUTION/STOP per route, storm arrival ETA, gust windows for lifting, risk windows & emerging-risk alerts, natural-language briefings via the AI assistant.'],
            ['Limitations & validation', 'Without NWP, onset of frontal events such as a shamal is forecast with less lead time; NWP data is coarse (km-scale) and cannot resolve local dust plumes; estimated globe temperature adds uncertainty. Validation: back-test on the stored site data (TWL MAE, zone-transition hit rate & false-alarm rate, visibility categorical skill), then a shadow-mode period before alerts go live.'],
          ].map(([h, t]) => (
            <div key={h} className="rounded-2xl bg-slate-50 p-4"><p className="font-bold text-gray-900 mb-1">{h}</p><p>{t}</p></div>
          ))}
        </div>
        <p className={cn('mt-3 text-[11px] text-gray-400')}>Targets (to be agreed with the customer): TWL MAE ≤ 15 W/m² at 6 h, zone-transition detection ≥ 85 % with ≤ 20 % false alarms.</p>
      </Card>
    </div>
  )
}

/** the Predictive & AI page is off while forecasting is outside the agreed scope */
export default function ForecastPage() {
  const router = useRouter()
  const { features, href } = useWm()
  useEffect(() => { if (!features.predictive) router.replace(href('/wm')) }, [router, features.predictive, href])
  return features.predictive ? <ForecastPageInner /> : null
}
