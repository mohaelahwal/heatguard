'use client'

import { Printer, Download, Sparkles, ClipboardList, Package, CircleCheck } from 'lucide-react'
import { useWm, MODE_LABEL } from '@/lib/wm/context'
import { compass, formatVis } from '@/lib/wm/physics'
import { OPTIONS, type OptionKey } from '@/lib/wm/config'
import { Card, DecisionPill, OptionTag, SeverityPill, ZonePill, timeLabel } from '@/components/wm/ui'
import { askWm } from '@/components/wm/ai-dock'

/* base scope: required to meet ADNOC's answers */
const BOQ = [
  ['Software', 'Heatguard Weather Monitoring licence', 1, 'site', '13 stations (4 main plant, 9 well pads); annual subscription or perpetual; on an ADNOC virtual platform'],
  ['Services', 'Installation, configuration, FAT/SAT, training', 1, 'lot', 'DCS register map; PAGA and EBI interfaces; TWL and cause & effect set-up'],
  ['Services', 'Support and maintenance (on site)', 1, 'year', 'Remote access not allowed: support and updates on site'],
  ['Integration', 'Interface cabinet with relay output modules', 1, 'lot', 'PAGA triggers if dry contacts; in a safe area on the plant UPS'],
  ['By ADNOC', 'Virtual machines, rack space, network ports, UPS power', 1, '—', 'ADNOC: no server required; rack, ports and UPS available'],
] as const

/* optional items: priced separately, at the end of both proposals */
const OPTION_ROWS = (Object.keys(OPTIONS) as OptionKey[]).map(k => {
  const o = OPTIONS[k]
  const detail: Record<OptionKey, [string, string]> = {
    twin:  ['1 lot', '3D model of the plant from ADNOC plot plans, with live station zones, gates and cameras'],
    ai:    ['1 lot', 'Operator assistant running on site (no cloud, no internet): questions, summaries, PAGA wording'],
    cctv:  ['8 cameras', 'View-only, selected cameras of the ≈700 on Honeywell DVM'],
    gates: ['3 gates', 'Security Gates 1, 2 and Sulphur gate added to the C&E (Red Zone boom barrier is in the base)'],
  }
  return [o.code, o.name, detail[k][0], `${o.days} days`, detail[k][1]] as const
})

/* where each part of ADNOC's questionnaire and clarifications is handled */
const COVERAGE = [
  ['A', 'Weather stations (Q1–Q6)', 'Weather Stations · 13 stations read from the DCS'],
  ['B', 'DCS and historian (Q7–Q10)', 'Integrations · on-site data history'],
  ['C', 'PAGA and access control (Q11–Q14)', 'Alerts & PAGA · Red Zone boom barrier'],
  ['D', 'Network and outside data (Q15–Q17)', 'Integrations · no external route, no remote access'],
  ['E', 'Hosting, field and CCTV (Q18–Q22)', 'Integrations · CCTV (option)'],
  ['+', 'ADNOC clarifications (C-1–C-3)', '4 + 9 stations · two data paths · no remote access'],
]

const ASSUMPTIONS = [
  'Station types, sensors and data paths as reported by ADNOC (10 Dec 2026) and clarified (15 Dec 2026): 4 Vaisala stations at the main plant and 9 Muir Matheson stations at the well pads.',
  'Main plant: the Vaisala stations report to a dedicated WMS system, which passes the values to the DCS over Modbus. Well pads: analogue, directly to the DCS. All 13 are read from Experion R530 over Modbus TCP, with a register map from ADNOC or Honeywell.',
  'No plant historian or historical weather data; Heatguard keeps the site data history from commissioning.',
  'ADNOC: no server required. The Heatguard software runs on an existing ADNOC virtual platform; rack space, network ports and UPS power are available.',
  'Tyco ACE 100 plays pre-recorded messages by zone when triggered by dry contacts or a network interface (to be confirmed).',
  'EBI R600 accepts entry-restriction requests for the Red Zone boom barrier over BACnet or Modbus.',
  'No external route and no remote access (confirmed): installation, support and software updates on site; no outside data is needed.',
  'Automatic PAGA and barrier actions only for rows of the HSE-approved cause-and-effect; operator approval otherwise.',
  'Options: Honeywell DVM allows view-only access to selected cameras (O-3); the AI assistant runs on the ADNOC virtual platform without internet (O-2).',
  'No new field equipment is included. Items marked TBC are subject to site survey and discussion with ADNOC.',
]
const SURVEY = [
  'Station locations (4 main plant, 9 well pads)', 'Experion R530 weather point list and Modbus register map', 'Update rate of the WMS-to-DCS Modbus link (main plant)', 'DCS write access for TWL and alarm status',
  'ADNOC virtual platform resources and network zone', 'Tyco ACE 100 trigger interface and PAGA zone list',
  'EBI R600 points for the Red Zone boom barrier', 'Cause & effect approval', 'OT cybersecurity requirements', 'Options: DVM access and camera IDs; plot plans for the Digital Twin; VM resources for the AI assistant',
]
const PHASES = [
  ['1', 'Kick-off & data onboarding', 'Days 1–7', 'Station list, register maps, interface details'],
  ['2', 'Platform installation & interfaces', 'Days 5–21', 'ADNOC virtual platform, DCS, PAGA, EBI'],
  ['3', 'Site configuration', 'Days 8–24', 'TWL procedure, limits, cause & effect, roles'],
  ['4', 'TWL validation', 'Days 15–30', 'Comparison with ADNOC’s current TWL readings'],
  ['5', 'FAT, SAT, parallel run & handover', 'Days 25–45', 'Tests with ADNOC, training, go-live on Day 45'],
]

function download(name: string, rows: (string | number)[][]) {
  const csv = rows.map(r => r.map(c => `"${String(c).replace(/"/g, '""')}"`).join(',')).join('\n')
  const a = document.createElement('a')
  a.href = URL.createObjectURL(new Blob([csv], { type: 'text/csv' }))
  a.download = name
  a.click()
  URL.revokeObjectURL(a.href)
}

export default function ReportsPage() {
  const { snapshot: s, strip, hour, mode, features } = useWm()
  if (!s) return null
  const next12 = strip.slice(hour, hour + 13).map(x => x.snap)
  const worstAhead = next12.reduce((a, b) => (b.plant.minVisM < a.plant.minVisM ? b : a), next12[0] ?? s)

  return (
    <div className="space-y-5">
      {/* Shift handover */}
      <Card tone="mint" title={<span className="flex items-center gap-2"><ClipboardList className="w-4 h-4" /> Shift handover report</span>}
        subtitle={`Generated ${timeLabel(s.time)} · ${MODE_LABEL[mode]}`}
        action={<div className="flex gap-2 print:hidden">
          {features.ai && <button onClick={() => askWm('Write a concise shift handover for the incoming supervisor: current conditions, active restrictions, what changes in the next 12 hours, and actions to take.')} className="text-[12px] font-semibold text-[#00A847] flex items-center gap-1"><Sparkles className="w-3.5 h-3.5" /> AI summary</button>}
          <button onClick={() => window.print()} className="text-[12px] font-semibold text-gray-600 flex items-center gap-1"><Printer className="w-3.5 h-3.5" /> Print</button>
          <button onClick={() => download(`stations-${s.time}.csv`, [['Station', 'Ta', 'RH', 'Wind', 'Gust', 'Dir', 'Pressure', 'TWL', 'Zone', 'Online'], ...s.stations.map(x => [x.id, x.ta, x.rh, x.windKmh, x.gustKmh, compass(x.windDir), x.pressure, x.twl, x.zone, x.stale ? 'no' : 'yes'])])} className="text-[12px] font-semibold text-gray-600 flex items-center gap-1"><Download className="w-3.5 h-3.5" /> CSV</button>
        </div>}>
        <div className="grid md:grid-cols-3 gap-4 text-[12px]">
          <div className="rounded-2xl bg-slate-50 p-4 space-y-1">
            <p className="font-bold text-gray-900 mb-1">Conditions at plant</p>
            <p>Air {s.plant.ta}°C · RH {s.plant.rh}%</p>
            <p>Wind {s.plant.windKmh} km/h from {compass(s.plant.windDir)}, gusts {s.plant.gustKmh}</p>
            {features.dustStorm && <p>Lowest visibility {formatVis(s.plant.minVisM)} · dust {s.plant.maxDust.toLocaleString()} µg/m³</p>}
            <p className="flex items-center gap-1.5">Worst TWL {s.plant.minTwl} <ZonePill zone={s.plant.worstZone} /></p>
            <p>Stations online {s.plant.online}/{s.plant.total}</p>
            {s.storm && <p className="text-amber-700 font-semibold">{s.storm.label}</p>}
          </div>
          {features.journeys ? (
            <div className="rounded-2xl bg-slate-50 p-4 space-y-1.5">
              <p className="font-bold text-gray-900 mb-1">Journeys</p>
              {s.routes.map(r => <p key={r.id} className="flex items-center justify-between gap-2"><span className="truncate">{r.name}</span><DecisionPill d={r.decision} /></p>)}
            </div>
          ) : (
            <div className="rounded-2xl bg-slate-50 p-4 space-y-1.5">
              <p className="font-bold text-gray-900 mb-1">Safety actions</p>
              <p>Stations in Buffer: <b>{s.stations.filter(x => !x.stale && x.zone === 'buffer').length}</b> · Withdrawal: <b>{s.stations.filter(x => !x.stale && x.zone === 'withdrawal').length}</b></p>
              <p>Red Zone boom barrier: <b>{s.alerts.some(a => a.access?.target === 'Red Zone boom barrier') ? 'entry restriction suggested' : 'normal access'}</b></p>
              <p>PAGA announcements suggested: <b>{s.alerts.filter(a => a.paga).length}</b></p>
            </div>
          )}
          <div className="rounded-2xl bg-slate-50 p-4 space-y-1.5">
            <p className="font-bold text-gray-900 mb-1">Next 12 hours</p>
            {features.dustStorm && <p>Worst visibility {formatVis(worstAhead.plant.minVisM)} at {timeLabel(worstAhead.time)}</p>}
            <p>Highest air temperature {Math.max(...next12.map(x => x.plant.ta))}°C</p>
            <p>Lowest TWL {Math.min(...next12.map(x => x.plant.minTwl))} W/m²</p>
            <p>Max gust {Math.max(...next12.map(x => x.plant.gustKmh))} km/h</p>
          </div>
        </div>
        {s.alerts.length > 0 && (
          <div className="mt-4 space-y-1.5">
            <p className="text-[11px] font-bold uppercase text-gray-400">Open alerts</p>
            {s.alerts.map(a => <p key={a.id} className="text-[12px] flex items-center gap-2"><SeverityPill s={a.severity} />{a.title}</p>)}
          </div>
        )}
      </Card>

      {/* Proposal pack */}
      <Card title="Questionnaire coverage" subtitle="Where each part of ADNOC's infrastructure answers is handled in the system">
        <div className="grid sm:grid-cols-2 lg:grid-cols-3 2xl:grid-cols-6 gap-2">
          {COVERAGE.map(([id, t, where]) => (
            <div key={id} className="rounded-xl bg-slate-50 px-3 py-2.5 flex gap-2.5">
              <CircleCheck className="w-4 h-4 text-[#00D15A] shrink-0 mt-0.5" />
              <div><p className="text-[12px] font-bold text-gray-900">{id} · {t}</p><p className="text-[11px] text-gray-500">{where}</p></div>
            </div>
          ))}
        </div>
      </Card>

      <Card title={<span className="flex items-center gap-2"><Package className="w-4 h-4" /> Preliminary BOQ · base scope</span>} subtitle="Required to meet ADNOC's answers · subject to site survey and discussion with ADNOC"
        action={<button onClick={() => download('preliminary-boq.csv', [['Layer', 'Item', 'Qty', 'Unit', 'Notes'], ...BOQ.map(r => [...r])])} className="text-[12px] font-semibold text-gray-600 flex items-center gap-1"><Download className="w-3.5 h-3.5" /> CSV</button>}>
        <div className="overflow-x-auto">
          <table className="w-full text-[12px] min-w-[700px]">
            <thead><tr className="text-left text-[10px] uppercase text-gray-400"><th className="py-2">Layer</th><th>Item</th><th className="text-right pr-4">Qty</th><th>Unit</th><th>Notes</th></tr></thead>
            <tbody>{BOQ.map(([l, i, q, u, n]) => <tr key={i} className="border-t border-slate-100"><td className="py-2 text-gray-400">{l}</td><td className="font-semibold text-gray-900">{i}</td><td className="text-right pr-4 font-bold">{q}</td><td>{u}</td><td className="text-gray-500">{n}</td></tr>)}</tbody>
          </table>
        </div>
      </Card>

      <Card title={<span className="flex items-center gap-2"><Package className="w-4 h-4" /> Optional items</span>} subtitle="Not required by ADNOC's answers · priced separately · ordered with the base they are delivered within the 45 days"
        action={<button onClick={() => download('optional-items.csv', [['Option', 'Item', 'Qty', 'Duration', 'Notes'], ...OPTION_ROWS.map(r => [...r])])} className="text-[12px] font-semibold text-gray-600 flex items-center gap-1"><Download className="w-3.5 h-3.5" /> CSV</button>}>
        <div className="overflow-x-auto">
          <table className="w-full text-[12px] min-w-[700px]">
            <thead><tr className="text-left text-[10px] uppercase text-gray-400"><th className="py-2">Option</th><th>Item</th><th>Qty</th><th>Duration</th><th>Notes</th></tr></thead>
            <tbody>{OPTION_ROWS.map(([c, i, q, d, n], j) => <tr key={c} className="border-t border-slate-100"><td className="py-2"><OptionTag k={(Object.keys(OPTIONS) as OptionKey[])[j]} /></td><td className="font-semibold text-gray-900">{i}</td><td>{q}</td><td className="font-bold">{d}</td><td className="text-gray-500">{n}</td></tr>)}</tbody>
          </table>
        </div>
      </Card>

      <div className="grid xl:grid-cols-3 gap-5">
        <Card title="Implementation phases" subtitle="45 calendar days from receipt of the complete data and interface access">
          <div className="space-y-2">{PHASES.map(([n, t, d, x]) => (
            <div key={n} className="flex gap-3 rounded-xl bg-slate-50 px-3 py-2.5">
              <span className="w-6 h-6 rounded-full bg-[#0C2A1F] text-[#00D15A] text-[11px] font-bold flex items-center justify-center shrink-0">{n}</span>
              <div><p className="text-[12px] font-bold text-gray-900">{t} <span className="text-gray-400 font-medium">· {d}</span></p><p className="text-[11px] text-gray-500">{x}</p></div>
            </div>
          ))}</div>
        </Card>
        <Card title="Assumptions (to be confirmed)">
          <ul className="space-y-1.5 text-[12px] text-gray-600 list-disc pl-4">{ASSUMPTIONS.map(a => <li key={a}>{a}</li>)}</ul>
        </Card>
        <Card title="Requires site survey / approval">
          <ul className="space-y-1.5 text-[12px] text-gray-600 list-disc pl-4">{SURVEY.map(a => <li key={a}>{a}</li>)}</ul>
        </Card>
      </div>
    </div>
  )
}
