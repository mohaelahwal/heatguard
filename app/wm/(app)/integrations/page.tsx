'use client'

import { ArrowDown, ShieldCheck, Server, Cpu, Radio, Network, MonitorSmartphone, Lock, CloudOff } from 'lucide-react'
import { cn } from '@/lib/utils'
import { integrationsFor } from '@/lib/wm/config'
import { useWm } from '@/lib/wm/context'
import { Card } from '@/components/wm/ui'

const LAYERS = [
  { icon: Radio, name: 'Field (existing)', items: ['4 Vaisala stations, main gas plant', '9 Muir Matheson stations, well pads (analogue, directly to the DCS)', 'Red Zone boom barrier', 'Outdoor cameras on Honeywell DVM'] },
  { icon: Server, name: 'Plant systems', items: ['Dedicated WMS system, main plant (Modbus to the DCS)', 'DCS Honeywell Experion R530 (Modbus TCP)', 'PAGA Tyco ACE 100', 'Access control Honeywell EBI R600 (BACnet / Modbus)', 'Honeywell DVM', 'Interface cabinet on plant UPS'] },
  { icon: Network, name: 'Network', items: ['Plant fibre', 'OT network zone agreed with ADNOC', 'Data diode: no external route', 'No remote access'] },
  { icon: Cpu, name: 'Heatguard platform', items: ['On an existing ADNOC virtual platform', 'Station values read from the DCS', 'TWL calculation & thresholds', 'Cause & effect: approval or automatic', 'On-site data history (no plant historian)', 'Alert engine & audit trail', 'AI assistant on site (option O-2)'] },
  { icon: MonitorSmartphone, name: 'User interface', items: ['Command center', 'Plant Digital Twin (option O-1)', 'Role-based views', 'Reports & handover', 'DCS displays (if approved)'] },
]

/** connector status shown per interface */
const HEALTH: Record<string, number> = {
  'Main-plant weather stations (4)': 42, 'Well-pad weather stations (9)': 120, 'PAGA': 18, 'CCTV (option O-3)': 260,
}

const EXTERNAL = [
  ['Station data', 'Read from the DCS inside the plant network (ADNOC preference). Nothing is connected at the stations, their loggers or the main-plant WMS system.'],
  ['Outside information', 'There is no external route (data diode). Any outside information, such as weather forecasts or official warnings, can be added only through a method ADNOC accepts under its cybersecurity specifications.'],
  ['Software updates and support', 'Remote access is not allowed (Q17, confirmed by ADNOC). Offline update packages are installed on site by Heatguard under ADNOC change management; faults are diagnosed with the control room by phone and fixed on site.'],
  ['AI assistant (option O-2)', 'Runs on site, on the ADNOC virtual platform, with no cloud service and no internet connection. It reads the same data as the operators and never sends PAGA or access actions itself.'],
  ['Hosting', 'No vendor server: the Heatguard software runs on an existing ADNOC virtual platform, in a room with rack space, network ports and UPS power.'],
]

export default function IntegrationsPage() {
  const { features } = useWm()
  return (
    <div className="space-y-5">
      <Card title="Solution architecture" subtitle="Built on the existing systems reported by ADNOC · everything runs on-premises inside the OT boundary">
        <div className="grid lg:grid-cols-[1fr_260px] gap-5">
          <div className="space-y-2">
            {LAYERS.map((l, i) => (
              <div key={l.name}>
                <div className={cn('rounded-2xl px-4 py-3 flex items-center gap-4', i < 3 ? 'bg-[#0C2A1F] text-white' : 'bg-slate-50')}>
                  <div className={cn('w-9 h-9 rounded-xl flex items-center justify-center shrink-0', i < 3 ? 'bg-[#00D15A]/15' : 'bg-white')}><l.icon className={cn('w-4 h-4', i < 3 ? 'text-[#00D15A]' : 'text-[#0C2A1F]')} /></div>
                  <p className="w-44 shrink-0 text-[13px] font-bold">{l.name}</p>
                  <div className="flex flex-wrap gap-1.5">{l.items.map(x => <span key={x} className={cn('text-[11px] rounded-full px-2.5 py-1', i < 3 ? 'bg-white/10 text-white/80' : 'bg-white text-gray-600 ring-1 ring-slate-100')}>{x}</span>)}</div>
                </div>
                {i < LAYERS.length - 1 && <div className="flex justify-center py-0.5"><ArrowDown className="w-4 h-4 text-gray-300" /></div>}
              </div>
            ))}
          </div>
          <div className="rounded-2xl ring-2 ring-dashed ring-amber-300 bg-amber-50/50 p-4 text-[12px] text-gray-700 space-y-3">
            <p className="font-bold text-gray-900 flex items-center gap-2"><Lock className="w-4 h-4 text-amber-600" /> OT boundary · no external route</p>
            <p><b>On-premises.</b> Station data, TWL, alarms and the PAGA and access logic all run inside the OT network, on an existing ADNOC virtual platform, with no external connection.</p>
            <p>No remote access: support and updates are done on site. Outside information comes in only through methods ADNOC accepts.</p>
          </div>
        </div>
      </Card>

      <Card title={<span className="flex items-center gap-2"><CloudOff className="w-4 h-4" /> Network, hosting and outside data</span>}
        subtitle="As reported by ADNOC: data diode, no external route, no remote access, no vendor server">
        <div className="overflow-x-auto">
          <table className="w-full text-[12px] min-w-[640px]">
            <thead><tr className="text-left text-[10px] uppercase text-gray-400"><th className="py-2 w-48">Topic</th><th>How the platform works</th></tr></thead>
            <tbody>{EXTERNAL.map(([f, a]) => (
              <tr key={f} className="border-t border-slate-100 align-top"><td className="py-2.5 font-bold text-gray-900">{f}</td><td className="text-gray-700 pr-4 py-2.5">{a}</td></tr>
            ))}</tbody>
          </table>
        </div>
      </Card>

      <Card tone="mint" title="Integration matrix" subtitle="Systems, interfaces and protocols as reported by ADNOC · Ref. = questionnaire question (Q) or ADNOC clarification (C)">
        <div className="overflow-x-auto">
          <table className="w-full text-[12px] min-w-[900px]">
            <thead><tr className="text-left text-[10px] uppercase text-gray-400"><th className="py-2">System</th><th>Product</th><th>Interface / protocol</th><th>Dir.</th><th>Data</th><th>Ref.</th><th>Status</th><th>Connector</th></tr></thead>
            <tbody>{integrationsFor(features).map(x => {
              const lat = HEALTH[x.system]
              return (
                <tr key={x.system} className="border-t border-slate-100">
                  <td className="py-2.5 font-bold text-gray-900">{x.system}</td><td>{x.product}</td><td>{x.protocol}</td><td>{x.direction}</td>
                  <td className="text-gray-600">{x.data}</td><td className="text-gray-400">{x.req}</td>
                  <td><span className={cn('text-[10px] font-bold px-2 py-0.5 rounded-full whitespace-nowrap', x.status === 'Ready' ? 'bg-emerald-50 text-emerald-700' : x.status === 'Planned' ? 'bg-violet-50 text-violet-700' : 'bg-amber-50 text-amber-700')}>{x.status}</span></td>
                  <td className="text-[11px]"><span className={cn('inline-block w-1.5 h-1.5 rounded-full mr-1.5', lat ? 'bg-[#00D15A]' : 'bg-gray-300')} />{lat ? `polling · ${lat} ms` : 'awaiting interface confirmation'}</td>
                </tr>
              )
            })}</tbody>
          </table>
        </div>
      </Card>

      <div className="grid md:grid-cols-2 xl:grid-cols-4 gap-5">
        {[
          ['Station data', 'All 13 stations are read from the control system, as ADNOC prefers. Main plant: the 4 Vaisala stations (QML201) report to a dedicated WMS system, which passes the values to the DCS over Modbus. Well pads: the 9 Muir Matheson stations (CR1000) are wired analogue directly to the DCS. Heatguard reads both from Experion R530 over Modbus TCP.'],
          ['DCS & data history', 'Read the weather points and, if ADNOC approves, write TWL zone and alarm summaries to Experion R530 over a Modbus TCP register map. There is no plant historian, so Heatguard keeps its own on-site history. Tag list and register map to be confirmed.'],
          ['PAGA', 'Pre-recorded EN/HI/AR messages per zone on the Tyco ACE 100, triggered by dry contacts or a network interface (to be confirmed). Each cause-and-effect row runs with operator approval or, once HSE approves the C&E, automatically. Every broadcast is logged.'],
          ['Access control', 'Red Zone boom barrier and entry restrictions sent to EBI R600 over BACnet or Modbus. Security Gates 1, 2 and the Sulphur gate can be added when they are connected to EBI (option O-4). Automatic actions only under the HSE-approved C&E; the operator can release at any time.'],
        ].map(([t, d]) => (
          <Card key={t} title={<span className="flex items-center gap-2"><ShieldCheck className="w-4 h-4 text-[#00A847]" />{t}</span>}><p className="text-[12px] text-gray-600 leading-relaxed">{d}</p></Card>
        ))}
      </div>
    </div>
  )
}
