'use client'

import { ArrowDown, ShieldCheck, Server, Cpu, Radio, Network, Database, MonitorSmartphone, Lock } from 'lucide-react'
import { cn } from '@/lib/utils'
import { INTEGRATIONS } from '@/lib/wm/config'
import { Card } from '@/components/wm/ui'

const LAYERS = [
  { icon: Radio, name: 'Field', items: ['4 × MAWS301', '9 × Muir Matheson', '+ globe / visibility / PM10 sensors', 'CCTV (road & field)', 'Fog / LiDAR (selected)'] },
  { icon: Cpu, name: 'Edge / site processing', items: ['Modbus & serial gateways', 'TWL computation & thresholds', 'Local alarm logic (fail-safe)', 'Store-and-forward buffer'] },
  { icon: Network, name: 'Communications', items: ['Plant fibre (validate)', 'Well-pad links (validate)', 'OT network zones', 'Interface panels'] },
  { icon: Server, name: 'Integration', items: ['DCS Experion R530', 'Historian PHD', 'PAGA ACE 100 (relay I/O)', 'Access control EBI R600'] },
  { icon: Database, name: 'Analytics platform', items: ['Time-series store', 'Forecast & bias correction', 'Alert engine & audit', 'AI assistant'] },
  { icon: MonitorSmartphone, name: 'User interface', items: ['Command center (this app)', 'Role-based views', 'Reports & handover', 'DCS faceplates'] },
]

function health(i: number) {
  // deterministic demo connector health
  const lat = [42, 120, 0, 0, 18, 0, 260, 0][i] ?? 0
  return lat ? { state: 'ok', text: `polling · ${lat} ms` } : { state: 'pending', text: 'awaiting interface confirmation' }
}

export default function IntegrationsPage() {
  return (
    <div className="space-y-5">
      <Card title="Solution architecture (D1)" subtitle="Layered design per the preliminary briefing — core safety functions run on-premises inside the OT boundary">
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
            <p className="font-bold text-gray-900 flex items-center gap-2"><Lock className="w-4 h-4 text-amber-600" /> OT boundary & data diode</p>
            <p>External data connectivity is <b>not assumed</b>. Station data, TWL, alarms and PAGA/access logic run on the edge and platform servers inside the OT network.</p>
            <p>If approved, a one-way data diode can publish summaries to the enterprise network and import an external forecast via a DMZ. Without it, forecasting falls back to station trends + historian models.</p>
            <p className="text-[11px] text-gray-500">This hosted demo uses public forecast data only to illustrate the platform.</p>
          </div>
        </div>
      </Card>

      <Card title="Integration matrix (D4)" subtitle="Systems, interfaces, protocols, dependencies — status reflects this demo">
        <div className="overflow-x-auto">
          <table className="w-full text-[12px] min-w-[900px]">
            <thead><tr className="text-left text-[10px] uppercase text-gray-400"><th className="py-2">System</th><th>Product</th><th>Interface / protocol</th><th>Dir.</th><th>Data</th><th>Req.</th><th>Status</th><th>Connector</th></tr></thead>
            <tbody>{INTEGRATIONS.map((x, i) => {
              const h = health(i)
              return (
                <tr key={x.system} className="border-t border-slate-100">
                  <td className="py-2.5 font-bold text-gray-900">{x.system}</td><td>{x.product}</td><td>{x.protocol}</td><td>{x.direction}</td>
                  <td className="text-gray-600">{x.data}</td><td className="text-gray-400">{x.req}</td>
                  <td><span className={cn('text-[10px] font-bold px-2 py-0.5 rounded-full', x.status === 'Simulated' ? 'bg-sky-50 text-sky-700' : x.status === 'Planned' ? 'bg-violet-50 text-violet-700' : 'bg-amber-50 text-amber-700')}>{x.status}</span></td>
                  <td className="text-[11px]"><span className={cn('inline-block w-1.5 h-1.5 rounded-full mr-1.5', h.state === 'ok' ? 'bg-[#00D15A]' : 'bg-gray-300')} />{h.text}</td>
                </tr>
              )
            })}</tbody>
          </table>
        </div>
      </Card>

      <div className="grid md:grid-cols-3 gap-5">
        {[
          ['DCS & historian (R6)', 'Publish TWL zone, visibility status and alarm summaries to Experion R530 via Modbus TCP register map (OPC UA if supported). Read historical weather from PHD for model training; write TWL history back as derived tags. All tag lists subject to signal-list confirmation.'],
          ['PAGA (R4)', 'Pre-recorded EN/AR message banks per zone on the ACE 100, triggered by relay / dry-contact outputs from an interface panel. Logic: alert → operator approval → contact pulse → message ID. Supervision feedback contact confirms playback.'],
          ['Access control (R5)', 'Suggested restrictions (zone entry, gate exit holds) raised to EBI R600 via BACnet/IP or Modbus only after operator approval and safety-logic review. No automatic barrier actuation in the initial phase.'],
        ].map(([t, d]) => (
          <Card key={t} title={<span className="flex items-center gap-2"><ShieldCheck className="w-4 h-4 text-[#00A847]" />{t}</span>}><p className="text-[12px] text-gray-600 leading-relaxed">{d}</p></Card>
        ))}
      </div>
    </div>
  )
}
