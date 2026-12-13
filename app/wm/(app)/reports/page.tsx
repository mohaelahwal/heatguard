'use client'

import { Printer, Download, Sparkles, ClipboardList, Package, CircleCheck } from 'lucide-react'
import { useWm, MODE_LABEL } from '@/lib/wm/context'
import { compass, formatVis } from '@/lib/wm/physics'
import { Card, DecisionPill, SeverityPill, ZonePill, timeLabel } from '@/components/wm/ui'
import { askWm } from '@/components/wm/ai-dock'

const BOQ = [
  ['Integration', 'Digital output module (PAGA, beacons)', 3, 'ea', 'Final number from the C&E, PAGA zones and beacons'],
  ['Integration', 'Interface cabinet (safe area)', 1, 'ea', 'Terminals, 24 V DC with battery backup, switch; fed from the plant UPS'],
  ['Integration', 'Network equipment and firewall rules', 1, 'TBC', 'To ADNOC OT standard; after survey'],
  ['Field', 'Black-globe temperature sensor (ISO 7726), Zone 1', 13, 'ea', 'One per station'],
  ['Field', 'Forward-scatter visibility sensor, Zone 1', 6, 'ea', 'One per route + one at the main plant'],
  ['Field', 'TWL field beacon, Zone 1 Ex LED', 13, 'ea', 'One per station; locations by survey'],
  ['Field', 'Zone 1 installation items', 1, 'lot', 'Ex d / Ex e enclosures, IS isolators, certified glands (IECEx / ATEX)'],
  ['Option', 'Optical PM10 monitor', 1, 'opt.', 'Exposure information for PPE decisions'],
  ['Option', 'Heatguard servers (duty / standby)', 2, 'opt.', 'Only if ADNOC does not provide virtual machines'],
  ['Option', 'UPS for the servers', 2, 'opt.', 'Only if the plant UPS cannot be used'],
  ['Option', 'Industrial safety-logic controller', 1, 'opt.', 'Redundant PLC; SIL-rated if HSE requires'],
  ['Option', 'On-premises AI server (GPU)', 1, 'opt.', 'AI assistant with no external route'],
  ['Option', 'Rain gauge, Zone 1', 1, 'opt.', 'Confirms heavy rain on site with NCM warnings'],
  ['Option', 'Barrier extension (Security Gates 1, 2, Sulphur gate)', 3, 'opt.', 'Red Zone boom barrier is in the base scope'],
  ['Software', 'Heatguard Weather Monitoring licence', 1, 'site', 'Annual subscription or perpetual licence; runs on ADNOC virtual machines'],
  ['Services', 'Installation, FAT/SAT, training', 1, 'lot', 'Incl. DCS register map, C&E configuration and parallel run'],
  ['Services', 'Support and maintenance (on site)', 1, 'year', 'No remote access: support and updates on site'],
  ['Customised', 'Plant Digital Twin', 1, 'opt.', 'Built from ADNOC plot plans'],
  ['Customised', 'CCTV connectivity through Honeywell DVM', 8, 'opt.', 'Selected road cameras of the ≈700 on DVM'],
] as const

const DELIVERABLES = [
  ['D1', 'Architecture & solution description', 'Integrations → architecture'],
  ['D2', 'Platform, OEMs & technologies', 'Integrations · BOQ'],
  ['D3', 'Sensors, gateways, edge, network', 'Stations → data gaps · BOQ'],
  ['D4', 'Integration matrix', 'Integrations → matrix'],
  ['D5', 'TWL calculation & alerting logic', 'Heat Stress (TWL)'],
  ['D6', 'AI / predictive functionality', 'Predictive & AI → model card'],
  ['D7', 'PAGA, access, DCS, data history approach', 'Alerts · PAGA · Access, Integrations'],
  ['D8', 'Fog, vehicle safety, emergency signage', 'Journeys & CCTV'],
  ['D9', 'Preliminary BOQ', 'Reports (below)'],
  ['D10', 'Methodology, milestones, timeline', 'Reports (below)'],
  ['D11', 'Assumptions, exclusions, risks, gaps', 'Reports (below)'],
  ['D12', 'Items needing survey / approval', 'Reports (below)'],
]

const ASSUMPTIONS = [
  'Station models and comms paths as reported by ADNOC (10 Dec 2026); not physically verified. All station values read from the Experion R530 DCS over Modbus TCP.',
  'No plant historian or historical weather data; Heatguard keeps the site data history from commissioning.',
  'Plant fibre available to station and camera locations; well-pad links to be validated separately.',
  'No external route from the OT network; outside data (NCM warnings, forecast files) only through ADNOC-accepted methods.',
  'PAGA (Tyco ACE 100) via pre-recorded message banks, triggered by dry contacts or its network interface (TBC).',
  'No remote access: support and software updates are done on site.',
  'Heatguard software runs on ADNOC virtual machines (ADNOC: no server required); vendor servers are an option. Plant UPS used (ADNOC: available).',
  'Station counts (4 + 9) from the briefing; to be confirmed. Items marked TBC are subject to site survey and discussion with ADNOC.',
  'Automatic PAGA and barrier actions only for rows of the HSE-approved cause-and-effect; operator approval otherwise.',
  'TWL procedure, zone limits and controls to be confirmed by the customer HSE function.',
  'Field locations are Zone 1; new field equipment certified (IECEx / ATEX) for the confirmed gas group and temperature class.',
]
const SURVEY = [
  'Mast mounting & power for new globe / visibility sensors and beacons', 'Experion R530 weather tag list and Modbus register map', 'DCS write access for TWL / visibility status',
  'Gas group and T-class at Zone 1 locations', 'Network zones; ADNOC virtual machine resources', 'Tyco ACE 100 interface and PAGA zone map',
  'EBI R600 interface & OEM approval', 'Cause & effect approval and SIL assessment', 'NCM warning transfer method', 'Cybersecurity assessment & diode policy', 'Honeywell DVM camera IDs and SDK access',
]
const PHASES = [
  ['1', 'Kick-off & data onboarding', 'Days 1–7', 'Signal lists, register maps, site model'],
  ['2', 'Platform installation & interfaces', 'Days 5–21', 'ADNOC VMs, DCS, PAGA, EBI, DVM'],
  ['3', 'Site configuration', 'Days 8–24', 'TWL procedure, limits, cause & effect, beacons, roles'],
  ['4', 'Calibration & back-testing', 'Days 10–30', 'Nowcast tuning on live data, validation report'],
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
        <Card title="Implementation phases (D10)" subtitle="45 calendar days from receipt of the complete data and interface access">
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
