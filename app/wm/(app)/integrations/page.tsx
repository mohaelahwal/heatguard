'use client'

import { ArrowDown, ShieldCheck, Server, Cpu, Radio, Network, Database, MonitorSmartphone, Lock, CloudOff } from 'lucide-react'
import { cn } from '@/lib/utils'
import { INTEGRATIONS } from '@/lib/wm/config'
import { Card } from '@/components/wm/ui'

const LAYERS = [
  { icon: Radio, name: 'Field', items: ['4 × Vaisala (Modbus TCP to the DCS)', '9 × Muir Matheson (analogue to the DCS)', '+ Zone 1 globe / visibility sensors', 'TWL field beacons (Zone 1 Ex)', 'CCTV on Honeywell DVM'] },
  { icon: Cpu, name: 'Edge / site processing', items: ['Station values read from the DCS (Modbus TCP)', 'TWL computation & thresholds', 'Cause & effect: approval or automatic', 'Store-and-forward buffer, UPS-backed', 'ADNOC virtual machines (servers optional)'] },
  { icon: Network, name: 'Communications', items: ['Plant fibre (validate)', 'Well-pad links (validate)', 'OT network zones', 'Interface panels in safe areas'] },
  { icon: Server, name: 'Integration', items: ['DCS Experion R530 (Modbus TCP)', 'PAGA Tyco ACE 100', 'Access control EBI R600 (BACnet / Modbus)', 'CCTV Honeywell DVM', 'Industrial safety controller (option)'] },
  { icon: Database, name: 'Analytics platform', items: ['Time-series store (replaces a historian)', 'Site-based forecasting (on-premises)', 'NCM warnings', 'Alert engine & audit', 'AI assistant (on-premises server)'] },
  { icon: MonitorSmartphone, name: 'User interface', items: ['Command center (this app)', 'Role-based views', 'Reports & handover', 'DCS faceplates'] },
]

/** connector status shown per interface */
const HEALTH: Record<string, number> = {
  'Main-plant weather stations': 42, 'Well-pad weather stations': 120, 'PAGA': 18, 'CCTV': 260,
}

const EXTERNAL = [
  ['Weather forecast', 'Site-based forecasting: 0–6 h nowcast from live station trends, up to 72 h from models trained on the site data the system collects (there is no plant historian). NWP and CAMS dust files extend the outlook to 7 days if ADNOC accepts a method to bring them in.', 'NWP (ECMWF, GFS) and CAMS dust on the hosted platform; 7-day outlook.'],
  ['NCM warnings', 'Heavy-rain and high-wind bulletins received through an ADNOC-accepted method, or entered by the control room.', 'Same, plus automatic import on the hosted platform.'],
  ['AI assistant', 'Language model on an on-premises GPU server (option). Never used in alarm or control logic.', 'Hosted model, used from the corporate network.'],
  ['Software updates', 'Offline update packages installed on site by Heatguard under ADNOC change management (no remote access).', 'Hosted platform updated by Heatguard; edge servers as on-premises.'],
]

export default function IntegrationsPage() {
  return (
    <div className="space-y-5">
      <Card title="Solution architecture (D1)" subtitle="Layered design per the preliminary briefing — all safety functions run on-premises inside the OT boundary">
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
            <p><b>On-premises is the recommended deployment.</b> Station data, TWL, forecasting, alarms, beacons and the PAGA/access logic all run inside the OT network — on ADNOC virtual machines (Heatguard servers only if ADNOC requires them) — with no external connection. No remote access: support and updates are done on site.</p>
            <p>Outside data (NCM warnings, forecast files) comes in only through methods ADNOC accepts. A hybrid option with a one-way export through the data diode is available if ADNOC approves it.</p>
          </div>
        </div>
      </Card>

      <Card title={<span className="flex items-center gap-2"><CloudOff className="w-4 h-4" /> Deployment & data from outside the plant</span>}
        subtitle="How each function works with no external route (recommended) and with the optional hybrid set-up">
        <div className="overflow-x-auto">
          <table className="w-full text-[12px] min-w-[760px]">
            <thead><tr className="text-left text-[10px] uppercase text-gray-400"><th className="py-2 w-40">Function</th><th>On-premises · recommended</th><th>Hybrid · only if ADNOC approves</th></tr></thead>
            <tbody>{EXTERNAL.map(([f, a, b]) => (
              <tr key={f} className="border-t border-slate-100 align-top"><td className="py-2.5 font-bold text-gray-900">{f}</td><td className="text-gray-700 pr-4 py-2.5">{a}</td><td className="text-gray-500 py-2.5">{b}</td></tr>
            ))}</tbody>
          </table>
        </div>
        <p className="mt-2 text-[11px] text-gray-400">This reference system runs on the hosted platform and uses NWP forecasts.</p>
      </Card>

      <Card tone="mint" title="Integration matrix (D4)" subtitle="Systems, interfaces, protocols, dependencies">
        <div className="overflow-x-auto">
          <table className="w-full text-[12px] min-w-[900px]">
            <thead><tr className="text-left text-[10px] uppercase text-gray-400"><th className="py-2">System</th><th>Product</th><th>Interface / protocol</th><th>Dir.</th><th>Data</th><th>Req.</th><th>Status</th><th>Connector</th></tr></thead>
            <tbody>{INTEGRATIONS.map(x => {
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
          ['Station data (R1)', 'All station data is read from the control system, as ADNOC prefers. Main plant: the Vaisala stations (QML201) send Modbus TCP over the plant fibre to the DCS. Well pads: the Muir Matheson stations (CR1000) are wired analogue to the DCS. Heatguard reads both from Experion R530 over Modbus TCP; nothing is connected at the station loggers.'],
          ['DCS & data history (R6)', 'Read weather points and, if ADNOC approves, write TWL zone, visibility status and alarm summaries to Experion R530 over a Modbus TCP register map. There is no plant historian, so Heatguard keeps its own on-site history of readings, forecasts, alarms and actions. Tag lists subject to signal-list confirmation.'],
          ['PAGA (R4)', 'Pre-recorded EN/HI/AR message banks per zone on the Tyco ACE 100, triggered by dry contacts or its network interface (to be confirmed). Each cause-and-effect row runs with operator approval or, once HSE approves the C&E, automatically. A supervision contact confirms playback and every broadcast is logged.'],
          ['Access control (R5)', 'Red Zone boom barrier hold and zone restrictions sent to EBI R600 via BACnet/IP or Modbus (Security Gates 1, 2 and the Sulphur gate as an option). Automatic barrier blocking is available per C&E row after HSE approval and safety-logic review; the operator can release at any time. An industrial safety controller can host this logic if required.'],
        ].map(([t, d]) => (
          <Card key={t} title={<span className="flex items-center gap-2"><ShieldCheck className="w-4 h-4 text-[#00A847]" />{t}</span>}><p className="text-[12px] text-gray-600 leading-relaxed">{d}</p></Card>
        ))}
      </div>
    </div>
  )
}
