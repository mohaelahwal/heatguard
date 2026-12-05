'use client'

import { useRef, useState } from 'react'
import { Megaphone, Volume2, Loader2, Lock, CircleCheck, Ban, Check, ShieldAlert, ScrollText, Sparkles, Languages } from 'lucide-react'
import { cn } from '@/lib/utils'
import { useWm } from '@/lib/wm/context'
import type { Alert } from '@/lib/wm/snapshot'
import { Card, SeverityPill, timeLabel } from '@/components/wm/ui'
import { askWm } from '@/components/wm/ai-dock'

interface Audit { id: number; at: string; kind: 'PAGA' | 'Access' | 'Ack'; text: string; by: string; result: string }

const ZONES = ['Plant-wide', 'Main plant', 'Process area', 'Well pads', 'Accommodation camp', 'All drivers']

type Lang = 'en' | 'hi' | 'ar'

export default function AlertsPage() {
  const { snapshot: s, settings } = useWm()
  const [acked, setAcked] = useState<Set<string>>(new Set())
  const [selected, setSelected] = useState<string | null>(null)
  const [en, setEn] = useState('')
  const [hi, setHi] = useState('')
  const [ar, setAr] = useState('')
  const [translating, setTranslating] = useState(false)
  const [zone, setZone] = useState('Plant-wide')
  const [operator, setOperator] = useState('Control room operator')
  const [playing, setPlaying] = useState<Lang | null>(null)
  const [audit, setAudit] = useState<Audit[]>([])
  const [decisions, setDecisions] = useState<Record<string, 'approved' | 'rejected'>>({})
  const [reason, setReason] = useState<Record<string, string>>({})
  const audioRef = useRef<HTMLAudioElement | null>(null)

  if (!s) return null
  const pagaAlerts = s.alerts.filter(a => a.paga)
  const accessAlerts = s.alerts.filter(a => a.access)

  function log(kind: Audit['kind'], text: string, result: string) {
    setAudit(a => [{ id: Date.now() + Math.random(), at: s!.time, kind, text, by: operator, result }, ...a])
  }

  function load(a: Alert) {
    setSelected(a.id); setEn(a.paga!.en); setHi(a.paga!.hi); setAr(a.paga!.ar); setZone(a.paga!.zone.startsWith('WP') || a.paga!.zone.startsWith('MP') ? 'Main plant' : a.paga!.zone)
  }

  async function translate() {
    if (!en.trim()) return
    setTranslating(true)
    try {
      const res = await fetch('/api/wm/translate', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ text: en }) })
      const j = await res.json()
      if (!res.ok) throw new Error(j.error ?? 'Translation failed')
      setHi(j.hi); setAr(j.ar)
    } catch (e) {
      alert(e instanceof Error ? e.message : 'Translation failed')
    } finally { setTranslating(false) }
  }

  async function preview(lang: Lang) {
    const text = lang === 'en' ? en : lang === 'hi' ? hi : ar
    if (!text.trim()) return
    setPlaying(lang)
    try {
      const res = await fetch('/api/wm/speak', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ text, voice: settings.voice, style: 'paga' }) })
      if (!res.ok) throw new Error((await res.json().catch(() => ({}))).error ?? 'Voice preview failed')
      const url = URL.createObjectURL(await res.blob())
      audioRef.current?.pause()
      const a = new Audio(url); audioRef.current = a
      a.onended = () => { setPlaying(null); URL.revokeObjectURL(url) }
      await a.play()
    } catch (e) {
      setPlaying(null)
      alert(e instanceof Error ? e.message : 'Voice preview failed')
    }
  }

  return (
    <div className="space-y-5">
      <div className="grid xl:grid-cols-12 gap-5">
        {/* alert list */}
        <Card className="xl:col-span-5" title="Active alerts" subtitle={`${s.alerts.length} at ${timeLabel(s.time)} · acknowledge to clear from the bell`}>
          <div className="space-y-2 max-h-[560px] overflow-y-auto pr-1">
            {s.alerts.length === 0 && <p className="text-[12px] text-gray-400">No active alerts at this time.</p>}
            {s.alerts.map(a => (
              <div key={a.id} className={cn('rounded-2xl px-3.5 py-3 ring-1 transition-colors', selected === a.id ? 'ring-[#00D15A] bg-emerald-50/50' : 'ring-slate-100 bg-white', acked.has(a.id) && 'opacity-50')}>
                <div className="flex items-start gap-2">
                  <SeverityPill s={a.severity} />
                  <span className="text-[10px] font-bold text-gray-400 mt-0.5">{a.category}</span>
                  <div className="flex-1" />
                  {!acked.has(a.id) && (
                    <button onClick={() => { setAcked(x => new Set(x).add(a.id)); log('Ack', a.title, 'Acknowledged') }} className="text-[11px] font-semibold text-gray-500 hover:text-gray-900 flex items-center gap-1"><Check className="w-3.5 h-3.5" />Ack</button>
                  )}
                </div>
                <p className="text-[13px] font-semibold text-gray-900 mt-1.5">{a.title}</p>
                <p className="text-[11.5px] text-gray-500">{a.detail}</p>
                <div className="flex gap-2 mt-2">
                  {a.paga && <button onClick={() => load(a)} className="text-[11px] font-bold text-[#0C2A1F] bg-[#00D15A]/15 rounded-lg px-2.5 py-1 flex items-center gap-1"><Megaphone className="w-3 h-3" /> PAGA</button>}
                  <button onClick={() => askWm(`Alert: ${a.title}. ${a.detail} What should the control room do now?`)} className="text-[11px] font-semibold text-gray-500 bg-slate-100 rounded-lg px-2.5 py-1 flex items-center gap-1"><Sparkles className="w-3 h-3" /> Ask AI</button>
                </div>
              </div>
            ))}
          </div>
        </Card>

        {/* PAGA console */}
        <Card tone="mint" className="xl:col-span-7" title={<span className="flex items-center gap-2"><Megaphone className="w-4 h-4" /> PAGA announcement console (R4)</span>}
          subtitle="Spectrum Lumnex ACE 100 · relay/dry-contact interface. Every broadcast requires operator approval.">
          {pagaAlerts.length > 0 && !selected && (
            <div className="mb-3 flex flex-wrap gap-1.5">
              <span className="text-[11px] text-gray-400 mr-1">Suggested from alerts:</span>
              {pagaAlerts.slice(0, 4).map(a => <button key={a.id} onClick={() => load(a)} className="text-[11px] font-semibold bg-slate-100 hover:bg-slate-200 rounded-full px-2.5 py-1">{a.title}</button>)}
            </div>
          )}
          <div className="grid md:grid-cols-3 gap-3">
            <label className="block">
              <span className="text-[11px] font-semibold text-gray-500 flex items-center justify-between">1 · English
                <button onClick={() => preview('en')} disabled={!!playing || !en} className="text-[#00A847] flex items-center gap-1 disabled:opacity-40">{playing === 'en' ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Volume2 className="w-3.5 h-3.5" />} Preview</button>
              </span>
              <textarea value={en} onChange={e => setEn(e.target.value)} rows={6} placeholder="Select an alert or type a message…" className="mt-1 w-full rounded-xl border border-gray-200 bg-white p-3 text-[12.5px] outline-none focus:border-[#00D15A]" />
            </label>
            <label className="block">
              <span className="text-[11px] font-semibold text-gray-500 flex items-center justify-between">2 · हिन्दी · Hindi
                <button onClick={() => preview('hi')} disabled={!!playing || !hi} className="text-[#00A847] flex items-center gap-1 disabled:opacity-40">{playing === 'hi' ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Volume2 className="w-3.5 h-3.5" />} Preview</button>
              </span>
              <textarea value={hi} onChange={e => setHi(e.target.value)} rows={6} placeholder="अलर्ट चुनें या संदेश लिखें…" className="mt-1 w-full rounded-xl border border-gray-200 bg-white p-3 text-[13px] outline-none focus:border-[#00D15A]" />
            </label>
            <label className="block">
              <span className="text-[11px] font-semibold text-gray-500 flex items-center justify-between">3 · العربية · Arabic
                <button onClick={() => preview('ar')} disabled={!!playing || !ar} className="text-[#00A847] flex items-center gap-1 disabled:opacity-40">{playing === 'ar' ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Volume2 className="w-3.5 h-3.5" />} Preview</button>
              </span>
              <textarea value={ar} onChange={e => setAr(e.target.value)} rows={6} dir="rtl" placeholder="اختر تنبيهاً أو اكتب رسالة…" className="mt-1 w-full rounded-xl border border-gray-200 bg-white p-3 text-[13px] outline-none focus:border-[#00D15A]" />
            </label>
          </div>
          <div className="mt-3 flex flex-wrap items-end gap-3">
            <label className="text-[11px] font-semibold text-gray-500">Zone
              <select value={zone} onChange={e => setZone(e.target.value)} className="mt-1 block h-9 rounded-xl border border-gray-200 px-2 text-[12.5px]">{ZONES.map(z => <option key={z}>{z}</option>)}</select>
            </label>
            <label className="text-[11px] font-semibold text-gray-500">Approved by
              <input value={operator} onChange={e => setOperator(e.target.value)} className="mt-1 block h-9 rounded-xl border border-gray-200 px-3 text-[12.5px]" />
            </label>
            <div className="flex-1" />
            <button onClick={translate} disabled={!en.trim() || translating}
              className="h-10 px-4 rounded-xl bg-white ring-1 ring-[#BFEFD3] text-[#0C2A1F] text-[12.5px] font-bold disabled:opacity-40 flex items-center gap-2">
              {translating ? <Loader2 className="w-4 h-4 animate-spin" /> : <Languages className="w-4 h-4 text-[#00A847]" />} Translate EN → HI + AR
            </button>
            <button disabled={!en.trim() || !hi.trim() || !ar.trim() || !operator.trim()}
              onClick={() => { log('PAGA', `[${zone}] ${en.slice(0, 90)}…`, 'Broadcast EN → HI → AR (relay output)'); setSelected(null); setEn(''); setHi(''); setAr('') }}
              className="h-10 px-4 rounded-xl bg-[#0C2A1F] text-white text-[12.5px] font-bold disabled:opacity-40 flex items-center gap-2"><Megaphone className="w-4 h-4" /> Approve & broadcast</button>
          </div>
          <p className="mt-2 text-[10.5px] text-gray-400">Sequence: chime → English → Hindi → Arabic, repeated twice. Live integration subject to interface, logic and cybersecurity approval.</p>
        </Card>
      </div>

      {/* Access control */}
      <Card title={<span className="flex items-center gap-2"><Lock className="w-4 h-4" /> Access-control & operational actions (R5)</span>}
        subtitle="Honeywell EBI R600 · BACnet/IP or Modbus. No barrier or access action happens without human approval.">
        {accessAlerts.length === 0 ? <p className="text-[12px] text-gray-400">No restriction suggested at this time.</p> : (
          <div className="grid md:grid-cols-2 xl:grid-cols-3 gap-3">
            {accessAlerts.map(a => {
              const d = decisions[a.id]
              return (
                <div key={a.id} className="rounded-2xl ring-1 ring-slate-100 p-4">
                  <div className="flex items-center gap-2"><ShieldAlert className="w-4 h-4 text-red-500" /><p className="text-[13px] font-bold text-gray-900">{a.access!.action}</p></div>
                  <p className="text-[11.5px] text-gray-500 mt-1">Target: <b>{a.access!.target}</b></p>
                  <p className="text-[11.5px] text-gray-500">Reason: {a.title}</p>
                  {d ? (
                    <p className={cn('mt-3 text-[12px] font-bold', d === 'approved' ? 'text-emerald-700' : 'text-gray-500')}>{d === 'approved' ? '✓ Approved — command sent' : '✗ Rejected'}</p>
                  ) : (
                    <>
                      <input placeholder="Justification (required)" value={reason[a.id] ?? ''} onChange={e => setReason(r => ({ ...r, [a.id]: e.target.value }))} className="mt-3 w-full h-8 rounded-lg border border-gray-200 px-2.5 text-[12px]" />
                      <div className="mt-2 flex gap-2">
                        <button disabled={!reason[a.id]?.trim()} onClick={() => { setDecisions(x => ({ ...x, [a.id]: 'approved' })); log('Access', `${a.access!.action} — ${a.access!.target}`, `Approved: ${reason[a.id]}`) }}
                          className="flex-1 h-8 rounded-lg bg-[#0C2A1F] text-white text-[11.5px] font-bold disabled:opacity-40 flex items-center justify-center gap-1"><CircleCheck className="w-3.5 h-3.5" />Approve</button>
                        <button onClick={() => { setDecisions(x => ({ ...x, [a.id]: 'rejected' })); log('Access', `${a.access!.action} — ${a.access!.target}`, `Rejected${reason[a.id] ? `: ${reason[a.id]}` : ''}`) }}
                          className="flex-1 h-8 rounded-lg bg-slate-100 text-[11.5px] font-bold flex items-center justify-center gap-1"><Ban className="w-3.5 h-3.5" />Reject</button>
                      </div>
                    </>
                  )}
                </div>
              )
            })}
          </div>
        )}
      </Card>

      <Card title={<span className="flex items-center gap-2"><ScrollText className="w-4 h-4" /> Audit trail</span>} subtitle="Write-once log, exported to PHD / reporting.">
        {audit.length === 0 ? <p className="text-[12px] text-gray-400">No actions yet.</p> : (
          <table className="w-full text-[12px]">
            <thead><tr className="text-left text-[10px] uppercase text-gray-400"><th className="py-2">Time</th><th>Type</th><th>Action</th><th>By</th><th>Result</th></tr></thead>
            <tbody>{audit.map(e => <tr key={e.id} className="border-t border-slate-100"><td className="py-2 tabular-nums whitespace-nowrap">{timeLabel(e.at)}</td><td className="font-bold">{e.kind}</td><td className="text-gray-700">{e.text}</td><td>{e.by}</td><td className="text-gray-500">{e.result}</td></tr>)}</tbody>
          </table>
        )}
      </Card>
    </div>
  )
}
