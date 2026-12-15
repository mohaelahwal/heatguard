'use client'

import { useState } from 'react'
import { RotateCcw, Video, SlidersHorizontal, Volume2, Check, Zap, Lightbulb } from 'lucide-react'
import { cn } from '@/lib/utils'
import { useWm, type WmSettings } from '@/lib/wm/context'
import { CAMERAS, causeEffectRows, type Features, type Thresholds } from '@/lib/wm/config'
import { Card } from '@/components/wm/ui'

const ALL_FIELDS: { key: keyof Thresholds; label: string; unit: string; help: string }[] = [
  { key: 'visStop', label: 'Journey STOP below', unit: 'm', help: 'No vehicle movement when visibility ahead is below this.' },
  { key: 'visGo', label: 'Journey GO at/above', unit: 'm', help: 'Between STOP and GO: convoy, lights, ≤ 20 km/h.' },
  { key: 'craneGustCaution', label: 'Crane caution gusts', unit: 'km/h', help: 'Monitor lifts above this.' },
  { key: 'craneGustStop', label: 'Crane stop gusts', unit: 'km/h', help: 'Suspend lifting above this.' },
  { key: 'dustCaution', label: 'Dust caution', unit: 'µg/m³', help: 'Masks advised.' },
  { key: 'dustStop', label: 'Dust high', unit: 'µg/m³', help: 'FFP2 masks, limit exposure.' },
]
/* visibility limits need journeys; dust limits need the dust sensors */
const fieldsFor = (x: Features) => ALL_FIELDS.filter(f =>
  (x.journeys || !f.key.startsWith('vis')) && (x.dustStorm || !f.key.startsWith('dust')))

const VOICES: WmSettings['voice'][] = ['alloy', 'verse', 'sage', 'coral']

function ModeSwitch({ auto, disabled, onChange }: { auto: boolean; disabled: boolean; onChange: (auto: boolean) => void }) {
  return (
    <div className={cn('inline-flex rounded-lg bg-slate-100 p-0.5 text-[11px] font-bold', disabled && 'opacity-50')}>
      <button disabled={disabled} onClick={() => onChange(false)} className={cn('px-2.5 py-1 rounded-md', !auto ? 'bg-white text-gray-900 shadow-sm' : 'text-gray-500')}>Approval</button>
      <button disabled={disabled} onClick={() => onChange(true)} className={cn('px-2.5 py-1 rounded-md', auto ? 'bg-[#0C2A1F] text-[#00D15A]' : 'text-gray-500')}>Auto</button>
    </div>
  )
}

function AutomationCard() {
  const { settings, updateSettings, features } = useWm()
  const CAUSE_EFFECT = causeEffectRows(features)
  const a = settings.automation
  const hasRef = a.approvalRef.trim().length > 0
  const on = a.enabled && hasRef
  const set = (patch: Partial<typeof a>) => updateSettings({ automation: { ...a, ...patch } })
  const setRow = (id: string, key: 'paga' | 'access', auto: boolean) =>
    set({ rows: { ...a.rows, [id]: { ...a.rows[id], [key]: auto } } })

  return (
    <Card title={<span className="flex items-center gap-2"><Zap className="w-4 h-4" /> Automatic actions · cause &amp; effect</span>}
      subtitle="Every PAGA announcement and access action needs operator approval by default. A row can run automatically once the HSE-approved cause-and-effect matrix is in force.">
      <div className="flex flex-wrap items-end gap-3 rounded-2xl bg-slate-50 p-3.5">
        <label className="text-[11px] font-semibold text-gray-500">HSE-approved C&amp;E reference
          <input value={a.approvalRef} onChange={e => set({ approvalRef: e.target.value })} placeholder="e.g. C&E document no. and revision"
            className="mt-1 block w-72 h-9 rounded-xl border border-gray-200 bg-white px-3 text-[12.5px]" />
        </label>
        <button disabled={!hasRef} onClick={() => set({ enabled: !a.enabled })}
          className={cn('h-9 px-4 rounded-xl text-[12.5px] font-bold disabled:opacity-40', on ? 'bg-[#0C2A1F] text-[#00D15A]' : 'bg-white ring-1 ring-gray-200 text-gray-700')}>
          {on ? 'Automatic mode on' : 'Automatic mode off'}
        </button>
        <p className="text-[11px] text-gray-400 basis-full">Enter the approved C&amp;E reference to enable automatic mode. Every automatic action is logged in the audit trail, shown to the operator and can be cancelled or released.</p>
      </div>
      <div className="overflow-x-auto mt-3">
        <table className="w-full text-[12px] min-w-[860px]">
          <thead><tr className="text-left text-[10px] uppercase text-gray-400"><th className="py-2 w-14">Row</th><th>Cause</th><th>PAGA effect</th><th className="w-[150px]">PAGA mode</th><th>Access effect (EBI)</th><th className="w-[150px]">Access mode</th>{features.beacons && <th>Beacon</th>}</tr></thead>
          <tbody>{CAUSE_EFFECT.map(ce => (
            <tr key={ce.id} className="border-t border-slate-100 align-middle">
              <td className="py-2 font-bold">{ce.id}</td>
              <td className="font-semibold text-gray-900">{ce.cause}</td>
              <td className="text-gray-600">{ce.paga ?? '—'}</td>
              <td>{ce.paga && <ModeSwitch auto={!!a.rows[ce.id]?.paga} disabled={!on} onChange={v => setRow(ce.id, 'paga', v)} />}</td>
              <td className="text-gray-600">{ce.access ?? '—'}</td>
              <td>{ce.access && <ModeSwitch auto={!!a.rows[ce.id]?.access} disabled={!on} onChange={v => setRow(ce.id, 'access', v)} />}</td>
              {features.beacons && <td className="text-gray-600">{ce.beacon ? <span className="inline-flex items-center gap-1"><Lightbulb className="w-3.5 h-3.5 text-amber-500" />{ce.beacon}</span> : '—'}</td>}
            </tr>
          ))}</tbody>
        </table>
      </div>
      <p className="mt-2 text-[11px] text-gray-400">{features.beacons && 'Beacons are indication only and always follow the TWL zone. '}Live automatic outputs follow ADNOC&apos;s safety logic review, with a SIL assessment where HSE requires it; outputs are only sent through the PAGA and EBI interfaces agreed with ADNOC.</p>
    </Card>
  )
}

export default function SettingsPage() {
  const { settings, updateSettings, resetSettings, features } = useWm()
  const FIELDS = fieldsFor(features)
  const [urls, setUrls] = useState<Record<string, string>>(settings.cameraUrls)
  const [saved, setSaved] = useState(false)

  return (
    <div className="space-y-5 max-w-5xl">
      <Card tone="mint" title={<span className="flex items-center gap-2"><SlidersHorizontal className="w-4 h-4" /> Decision limits</span>} subtitle={features.journeys ? 'Applied instantly to journeys, alerts, PAGA suggestions and the AI assistant' : 'Applied instantly to alerts and PAGA suggestions'}
        action={<button onClick={() => { resetSettings(); setUrls({}) }} className="text-[12px] font-semibold text-gray-500 flex items-center gap-1"><RotateCcw className="w-3.5 h-3.5" /> Reset all</button>}>
        <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-3">
          {FIELDS.map(f => (
            <label key={f.key} className="rounded-2xl bg-slate-50 p-3.5 block">
              <span className="text-[12px] font-bold text-gray-900">{f.label}</span>
              <div className="mt-1.5 flex items-center gap-2">
                <input type="number" min={0} value={settings.thresholds[f.key]}
                  onChange={e => updateSettings({ thresholds: { ...settings.thresholds, [f.key]: Number(e.target.value) } })}
                  className="w-28 h-9 rounded-xl border border-gray-200 bg-white px-3 text-[13px] font-semibold" />
                <span className="text-[12px] text-gray-400">{f.unit}</span>
              </div>
              <span className="block text-[11px] text-gray-400 mt-1.5">{f.help}</span>
            </label>
          ))}
        </div>
      </Card>

      <AutomationCard />

      <Card title={<span className="flex items-center gap-2"><Video className="w-4 h-4" /> CCTV streams</span>}
        subtitle="Paste a stream link per camera: HLS (.m3u8), MP4/WebM, YouTube or Vimeo. Leave empty to use the default feed. Saved in this browser.">
        <div className="space-y-2">
          {CAMERAS.map(c => (
            <div key={c.id} className="grid md:grid-cols-[220px_1fr] items-center gap-2">
              <p className="text-[12px]"><b>{c.id}</b> · {c.name}</p>
              <input value={urls[c.id] ?? ''} onChange={e => setUrls(u => ({ ...u, [c.id]: e.target.value.trim() }))} placeholder="Default feed — or https://…/stream.m3u8"
                className="h-9 rounded-xl border border-gray-200 px-3 text-[12.5px]" />
            </div>
          ))}
        </div>
        <button onClick={() => { updateSettings({ cameraUrls: Object.fromEntries(Object.entries(urls).filter(([, v]) => v)) }); setSaved(true); setTimeout(() => setSaved(false), 1500) }}
          className="mt-4 h-10 px-4 rounded-xl bg-[#0C2A1F] text-white text-[12.5px] font-bold flex items-center gap-2">{saved ? <><Check className="w-4 h-4" /> Saved</> : 'Save streams'}</button>
        <p className="mt-2 text-[11px] text-gray-400">Plant cameras come through the Honeywell DVM connector (SDK or stream export).</p>
      </Card>

      <Card title={<span className="flex items-center gap-2"><Volume2 className="w-4 h-4" /> {features.ai ? 'AI voice' : 'Preview voice'}</span>} subtitle={features.ai ? 'Voice used for spoken AI replies and PAGA previews' : 'Voice used to preview PAGA messages before they are sent'}>
        <div className="flex flex-wrap gap-2">
          {VOICES.map(v => (
            <button key={v} onClick={() => updateSettings({ voice: v })}
              className={`h-9 px-4 rounded-xl text-[12.5px] font-semibold capitalize ${settings.voice === v ? 'bg-[#00D15A] text-[#0C2A1F]' : 'bg-slate-100 text-gray-600'}`}>{v}</button>
          ))}
        </div>
      </Card>
    </div>
  )
}
