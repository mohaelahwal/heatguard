'use client'

import { Printer, Download, Sparkles, ClipboardList, Package, CircleCheck } from 'lucide-react'
import { useWm, MODE_LABEL } from '@/lib/wm/context'
import { compass, formatVis } from '@/lib/wm/physics'
import { Card, DecisionPill, SeverityPill, ZonePill, timeLabel } from '@/components/wm/ui'
import { askWm } from '@/components/wm/ai-dock'

const BOQ = [
  ['Field', 'Black-globe / TWL sensor (per station)', 13, 'ea', 'Fit to existing masts where possible'],
  ['Field', 'Forward-scatter visibility sensor', 7, 'ea', '1 per route + 2 at plant gates'],
  ['Field', 'Optical PM10 / dust monitor', 2, 'ea', 'Plant + upwind well pad'],
  ['Field', 'Pyranometer (well pads)', 3, 'ea', 'Representative well pads'],
  ['Field', 'Road / field CCTV camera (IP, IR, dust-rated)', 8, 'ea', 'RTSP, existing poles TBC'],
  ['Field', 'Fog / dust LiDAR detector (optional)', 1, 'ea', 'Main gate, subject to assessment'],
  ['Edge', 'Industrial edge server (redundant pair)', 2, 'ea', 'TWL engine, alarms, buffer'],
  ['Edge', 'Modbus/serial protocol gateway', 3, 'ea', 'NM10 / Muir Matheson / sensors'],
  ['Edge', 'RTSP → HLS video gateway', 1, 'ea', 'CCTV to dashboard'],
  ['Integration', 'PAGA relay interface panel (16 DO)', 1, 'ea', 'Dry contacts to ACE 100'],
  ['Integration', 'BACnet/Modbus interface to EBI R600', 1, 'lot', 'Subject to OEM approval'],
  ['Integration', 'DCS/PHD interface engineering', 1, 'lot', 'Signal list TBC'],
  ['Platform', 'Analytics platform & dashboard licences', 1, 'lot', 'On-prem, role-based'],
  ['Services', 'FAT/SAT, commissioning, training', 1, 'lot', 'Incl. shadow-mode validation'],
] as const

const DELIVERABLES = [
  ['D1', 'Architecture & solution description', 'Integrations → architecture'],
  ['D2', 'Platform, OEMs & technologies', 'Integrations · BOQ'],
  ['D3', 'Sensors, gateways, edge, network', 'Stations → data gaps · BOQ'],
  ['D4', 'Integration matrix', 'Integrations → matrix'],
  ['D5', 'TWL calculation & alerting logic', 'Heat Stress (TWL)'],
  ['D6', 'AI / predictive functionality', 'Predictive & AI → model card'],
  ['D7', 'PAGA, access, DCS, historian approach', 'Alerts · PAGA · Access, Integrations'],
  ['D8', 'Fog, vehicle safety, emergency signage', 'Journeys & CCTV'],
  ['D9', 'Preliminary BOQ', 'Reports (below)'],
  ['D10', 'Methodology, milestones, timeline', 'Reports (below)'],
  ['D11', 'Assumptions, exclusions, risks, gaps', 'Reports (below)'],
  ['D12', 'Items needing survey / approval', 'Reports (below)'],
]

const ASSUMPTIONS = [
  'Station models, comms paths and NM10 export capability as reported; not physically verified.',
  'Plant fibre available to station and camera locations; well-pad links to be validated separately.',
  'No external internet connectivity inside the OT network; external forecasts only via an approved diode/DMZ.',
  'PAGA via pre-recorded message banks triggered by dry contacts; no live TTS into PAGA in phase 1.',
  'No automatic barrier/access actuation in phase 1 — operator-approved requests only.',
  'TWL procedure, zone limits and controls to be confirmed by the customer HSE function.',
]
const SURVEY = [
  'Mast mounting & power for new globe/visibility sensors', 'NM10 data export / Modbus map', 'Well-pad communication paths',
  'DCS & PHD signal lists and network zones', 'PAGA zone map and spare relay capacity', 'EBI R600 interface licence & OEM approval',
  'CCTV pole positions & fields of view', 'Cybersecurity assessment & diode policy',
]
const PHASES = [
  ['1', 'Discovery & design', '4–6 wks', 'Site survey, signal lists, TWL procedure, cybersecurity design'],
  ['2', 'Pilot', '8 wks', '4 main-plant stations + 2 routes, dashboard, shadow-mode alerts'],
  ['3', 'Full deployment', '10–14 wks', 'All stations, sensors, CCTV, PAGA & access interfaces, DCS/PHD'],
  ['4', 'Validation & handover', '4 wks', 'Back-test, SAT, training, go-live of alerts'],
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
  const { snapshot: s, strip, hour, mode } = useWm()
  if (!s) return null
  const next12 = strip.slice(hour, hour + 13).map(x => x.snap)
  const worstAhead = next12.reduce((a, b) => (b.plant.minVisM < a.plant.minVisM ? b : a), next12[0] ?? s)

  return (
    <div className="space-y-5">
      {/* Shift handover */}
      <Card tone="mint" title={<span className="flex items-center gap-2"><ClipboardList className="w-4 h-4" /> Shift handover report</span>}
        subtitle={`Generated ${timeLabel(s.time)} · ${MODE_LABEL[mode]}`}
        action={<div className="flex gap-2 print:hidden">
          <button onClick={() => askWm('Write a concise shift handover for the incoming supervisor: current conditions, active restrictions, what changes in the next 12 hours, and actions to take.')} className="text-[12px] font-semibold text-[#00A847] flex items-center gap-1"><Sparkles className="w-3.5 h-3.5" /> AI summary</button>
          <button onClick={() => window.print()} className="text-[12px] font-semibold text-gray-600 flex items-center gap-1"><Printer className="w-3.5 h-3.5" /> Print</button>
          <button onClick={() => download(`stations-${s.time}.csv`, [['Station', 'Ta', 'RH', 'Wind', 'Gust', 'Dir', 'Visibility m', 'Dust', 'TWL', 'Zone', 'Online'], ...s.stations.map(x => [x.id, x.ta, x.rh, x.windKmh, x.gustKmh, compass(x.windDir), x.visM, x.dust, x.twl, x.zone, x.stale ? 'no' : 'yes'])])} className="text-[12px] font-semibold text-gray-600 flex items-center gap-1"><Download className="w-3.5 h-3.5" /> CSV</button>
        </div>}>
        <div className="grid md:grid-cols-3 gap-4 text-[12px]">
          <div className="rounded-2xl bg-slate-50 p-4 space-y-1">
            <p className="font-bold text-gray-900 mb-1">Conditions at plant</p>
            <p>Air {s.plant.ta}°C · RH {s.plant.rh}%</p>
            <p>Wind {s.plant.windKmh} km/h from {compass(s.plant.windDir)}, gusts {s.plant.gustKmh}</p>
            <p>Lowest visibility {formatVis(s.plant.minVisM)} · dust {s.plant.maxDust.toLocaleString()} µg/m³</p>
            <p className="flex items-center gap-1.5">Worst TWL {s.plant.minTwl} <ZonePill zone={s.plant.worstZone} /></p>
            <p>Stations online {s.plant.online}/{s.plant.total}</p>
            {s.storm && <p className="text-amber-700 font-semibold">{s.storm.label}</p>}
          </div>
          <div className="rounded-2xl bg-slate-50 p-4 space-y-1.5">
            <p className="font-bold text-gray-900 mb-1">Journeys</p>
            {s.routes.map(r => <p key={r.id} className="flex items-center justify-between gap-2"><span className="truncate">{r.name}</span><DecisionPill d={r.decision} /></p>)}
          </div>
          <div className="rounded-2xl bg-slate-50 p-4 space-y-1.5">
            <p className="font-bold text-gray-900 mb-1">Next 12 hours</p>
            <p>Worst visibility {formatVis(worstAhead.plant.minVisM)} at {timeLabel(worstAhead.time)}</p>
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
      <Card title="Proposal pack — deliverables coverage (D1–D12)" subtitle="Where each requested deliverable is demonstrated">
        <div className="grid sm:grid-cols-2 xl:grid-cols-4 gap-2">
          {DELIVERABLES.map(([id, t, where]) => (
            <div key={id} className="rounded-xl bg-slate-50 px-3 py-2.5 flex gap-2.5">
              <CircleCheck className="w-4 h-4 text-[#00D15A] shrink-0 mt-0.5" />
              <div><p className="text-[12px] font-bold text-gray-900">{id} · {t}</p><p className="text-[11px] text-gray-500">{where}</p></div>
            </div>
          ))}
        </div>
      </Card>

      <Card title={<span className="flex items-center gap-2"><Package className="w-4 h-4" /> Preliminary BOQ (D9)</span>} subtitle="Quantities where estimable — subject to site survey and detailed engineering"
        action={<button onClick={() => download('preliminary-boq.csv', [['Layer', 'Item', 'Qty', 'Unit', 'Notes'], ...BOQ.map(r => [...r])])} className="text-[12px] font-semibold text-gray-600 flex items-center gap-1"><Download className="w-3.5 h-3.5" /> CSV</button>}>
        <div className="overflow-x-auto">
          <table className="w-full text-[12px] min-w-[700px]">
            <thead><tr className="text-left text-[10px] uppercase text-gray-400"><th className="py-2">Layer</th><th>Item</th><th className="text-right pr-4">Qty</th><th>Unit</th><th>Notes</th></tr></thead>
            <tbody>{BOQ.map(([l, i, q, u, n]) => <tr key={i} className="border-t border-slate-100"><td className="py-2 text-gray-400">{l}</td><td className="font-semibold text-gray-900">{i}</td><td className="text-right pr-4 font-bold">{q}</td><td>{u}</td><td className="text-gray-500">{n}</td></tr>)}</tbody>
          </table>
        </div>
      </Card>

      <div className="grid xl:grid-cols-3 gap-5">
        <Card title="Implementation phases (D10)">
          <div className="space-y-2">{PHASES.map(([n, t, d, x]) => (
            <div key={n} className="flex gap-3 rounded-xl bg-slate-50 px-3 py-2.5">
              <span className="w-6 h-6 rounded-full bg-[#0C2A1F] text-[#00D15A] text-[11px] font-bold flex items-center justify-center shrink-0">{n}</span>
              <div><p className="text-[12px] font-bold text-gray-900">{t} <span className="text-gray-400 font-medium">· {d}</span></p><p className="text-[11px] text-gray-500">{x}</p></div>
            </div>
          ))}</div>
        </Card>
        <Card title="Assumptions & exclusions (D11)">
          <ul className="space-y-1.5 text-[12px] text-gray-600 list-disc pl-4">{ASSUMPTIONS.map(a => <li key={a}>{a}</li>)}</ul>
        </Card>
        <Card title="Requires site survey / approval (D12)">
          <ul className="space-y-1.5 text-[12px] text-gray-600 list-disc pl-4">{SURVEY.map(a => <li key={a}>{a}</li>)}</ul>
        </Card>
      </div>
    </div>
  )
}
