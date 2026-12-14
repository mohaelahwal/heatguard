'use client'

import { useRef, useState } from 'react'
import Link from 'next/link'
import { Megaphone, Volume2, Loader2, Lock, CircleCheck, Ban, Check, ShieldAlert, ScrollText, Sparkles, Languages, Zap, CloudLightning, Plus, X, Unlock } from 'lucide-react'
import { cn } from '@/lib/utils'
import { useWm, actionModeFor } from '@/lib/wm/context'
import { NCM_KIND_LABEL, NCM_LEVEL_LABEL, type Alert, type NcmKind, type NcmLevel } from '@/lib/wm/snapshot'
import { Card, SeverityPill, timeLabel } from '@/components/wm/ui'
import { FEATURES } from '@/lib/wm/config'
import { askWm } from '@/components/wm/ai-dock'

interface Audit { id: number | string; at: string; kind: 'PAGA' | 'Access' | 'Ack' | 'NCM'; text: string; by: string; result: string; auto?: boolean }

const NCM_STYLE: Record<NcmLevel, string> = {
  yellow: 'bg-yellow-100 text-yellow-800 ring-yellow-300',
  orange: 'bg-orange-100 text-orange-800 ring-orange-300',
  red: 'bg-red-100 text-red-700 ring-red-300',
}

function NcmCard({ onPaga, log }: { onPaga: (a: Alert) => void; log: (kind: Audit['kind'], text: string, result: string) => void }) {
  const { snapshot: s, addNcm, clearNcm } = useWm()
  const [open, setOpen] = useState(false)
  const [kind, setKind] = useState<NcmKind>('wind')
  const [level, setLevel] = useState<NcmLevel>('yellow')
  const [until, setUntil] = useState('18:00')
  const [peak, setPeak] = useState('')
  if (!s) return null

  function add() {
    const day = s!.time.slice(0, 11)
    const to = /^\d{2}:\d{2}$/.test(until) ? `${day}${until}` : s!.time
    addNcm({ kind, level, from: s!.time, to, peak: peak.trim() || (kind === 'wind' ? 'strong winds' : 'heavy rain') })
    log('NCM', `${NCM_LEVEL_LABEL[level]} warning · ${NCM_KIND_LABEL[kind]} until ${until}`, 'Recorded from NCM bulletin')
    setOpen(false); setPeak('')
  }

  return (
    <Card title={<span className="flex items-center gap-2"><CloudLightning className="w-4 h-4" /> NCM weather warnings</span>}
      subtitle="Heavy-rain and high-wind warnings from the National Center of Meteorology, received through an ADNOC-accepted method or entered by the control room. Until the NCM feed is connected, warnings in NCM format are raised from the site forecast."
      action={<button onClick={() => setOpen(o => !o)} className="text-[12px] font-semibold text-[#00A847] flex items-center gap-1 whitespace-nowrap"><Plus className="w-3.5 h-3.5" /> Record NCM warning</button>}>
      {open && (
        <div className="mb-3 rounded-2xl bg-slate-50 p-3 flex flex-wrap items-end gap-3">
          <label className="text-[11px] font-semibold text-gray-500">Type
            <select value={kind} onChange={e => setKind(e.target.value as NcmKind)} className="mt-1 block h-9 rounded-xl border border-gray-200 px-2 text-[12.5px]">
              <option value="wind">Strong winds</option><option value="rain">Heavy rain / thunderstorms</option>
            </select>
          </label>
          <label className="text-[11px] font-semibold text-gray-500">Level
            <select value={level} onChange={e => setLevel(e.target.value as NcmLevel)} className="mt-1 block h-9 rounded-xl border border-gray-200 px-2 text-[12.5px]">
              <option value="yellow">Yellow</option><option value="orange">Orange</option><option value="red">Red</option>
            </select>
          </label>
          <label className="text-[11px] font-semibold text-gray-500">Valid until
            <input value={until} onChange={e => setUntil(e.target.value)} placeholder="HH:mm" className="mt-1 block w-24 h-9 rounded-xl border border-gray-200 px-3 text-[12.5px]" />
          </label>
          <label className="text-[11px] font-semibold text-gray-500 flex-1 min-w-[180px]">Details from the bulletin
            <input value={peak} onChange={e => setPeak(e.target.value)} placeholder="e.g. winds up to 60 km/h, blowing dust" className="mt-1 block w-full h-9 rounded-xl border border-gray-200 px-3 text-[12.5px]" />
          </label>
          <button onClick={add} className="h-9 px-4 rounded-xl bg-[#0C2A1F] text-white text-[12.5px] font-bold">Add warning</button>
        </div>
      )}
      {s.ncm.length === 0 ? <p className="text-[12px] text-gray-400">No NCM warning in force for the next 12 hours.</p> : (
        <div className="grid md:grid-cols-2 gap-3">
          {s.ncm.map(w => (
            <div key={w.id} className="rounded-2xl ring-1 ring-slate-100 p-3.5">
              <div className="flex items-center gap-2">
                <span className={cn('text-[10px] font-bold uppercase px-2 py-0.5 rounded-full ring-1', NCM_STYLE[w.level])}>{NCM_LEVEL_LABEL[w.level]}</span>
                <p className="text-[13px] font-bold text-gray-900">{NCM_KIND_LABEL[w.kind]}</p>
                <div className="flex-1" />
                {w.source === 'operator' && <button onClick={() => { clearNcm(w.id); log('NCM', `${NCM_LEVEL_LABEL[w.level]} warning · ${NCM_KIND_LABEL[w.kind]}`, 'Cleared') }} className="text-gray-400 hover:text-gray-700" aria-label="Clear warning"><X className="w-4 h-4" /></button>}
              </div>
              <p className="text-[11.5px] text-gray-500 mt-1">Al Dhafra Region · {w.from.slice(11, 16)}–{w.to.slice(11, 16)} · {w.peak}</p>
              <div className="mt-2 flex items-center gap-2">
                <span className="text-[10.5px] text-gray-400">{w.source === 'operator' ? 'NCM bulletin · entered by control room' : 'Raised from the site forecast'}</span>
                <div className="flex-1" />
                <button onClick={() => { const a = s.alerts.find(x => x.id === `ncm-${w.id}`); if (a) onPaga(a) }} className="text-[11px] font-bold text-[#0C2A1F] bg-[#00D15A]/15 rounded-lg px-2.5 py-1 flex items-center gap-1"><Megaphone className="w-3 h-3" /> PAGA</button>
              </div>
            </div>
          ))}
        </div>
      )}
    </Card>
  )
}

const ZONES = FEATURES.journeys ? ['Plant-wide', 'Main plant', 'Process area', 'Well pads', 'Accommodation camp', 'All drivers'] : ['Plant-wide', 'Main plant', 'Process area', 'Well pads', 'Accommodation camp']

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
  const [cancelled, setCancelled] = useState<Set<string>>(new Set())
  const [released, setReleased] = useState<Set<string>>(new Set())
  const audioRef = useRef<HTMLAudioElement | null>(null)

  if (!s) return null
  const pagaAlerts = s.alerts.filter(a => a.paga)
  const accessAlerts = s.alerts.filter(a => a.access)
  const auto = settings.automation
  const autoOn = auto.enabled && auto.approvalRef.trim().length > 0
  const modeOf = (id: string) => actionModeFor(auto, id)
  const autoRows = Object.values(auto.rows).filter(r => r.paga || r.access).length

  // actions executed automatically at this hour under the approved cause & effect
  const autoAudit: Audit[] = s.alerts.flatMap(a => {
    const m = modeOf(a.id)
    const by = `Automatic · ${m.ce?.id}`
    const rows: Audit[] = []
    if (m.autoPaga && a.paga) rows.push({ id: `auto-p-${a.id}`, at: s.time, kind: 'PAGA', text: `[${a.paga.zone}] ${a.paga.en.slice(0, 90)}…`, by, auto: true,
      result: cancelled.has(a.id) ? 'Broadcast cancelled by operator' : 'Broadcast EN → HI → AR (PAGA trigger)' })
    if (m.autoAccess && a.access) rows.push({ id: `auto-a-${a.id}`, at: s.time, kind: 'Access', text: `${a.access.action} — ${a.access.target}`, by, auto: true,
      result: released.has(a.id) ? 'Released by operator' : 'Executed' })
    return rows
  })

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
      <div className={cn('rounded-2xl px-4 py-3 flex flex-wrap items-center gap-3 text-[12px] ring-1', autoOn ? 'bg-[#0C2A1F] text-white ring-[#0C2A1F]' : 'bg-white text-gray-600 ring-slate-100')}>
        <Zap className={cn('w-4 h-4', autoOn ? 'text-[#00D15A]' : 'text-gray-400')} />
        {autoOn
          ? <span><b>Automatic mode on</b> · approved C&amp;E: {auto.approvalRef} · {autoRows} row{autoRows === 1 ? '' : 's'} automatic. Automatic actions are logged below and can be cancelled or released by the operator.</span>
          : <span><b>Operator approval mode.</b> Every PAGA announcement and access action needs approval. Rows of the cause-and-effect matrix can be set to automatic once HSE approves it.</span>}
        <Link href="/wm/settings" className={cn('ml-auto font-bold', autoOn ? 'text-[#00D15A]' : 'text-[#00A847]')}>Cause &amp; effect →</Link>
      </div>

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
                  {modeOf(a.id).ce && <span className="text-[10px] font-bold text-gray-400 mt-0.5">· {modeOf(a.id).ce!.id}</span>}
                  {(modeOf(a.id).autoPaga || modeOf(a.id).autoAccess) && <span className="text-[9.5px] font-bold uppercase bg-[#0C2A1F] text-[#00D15A] rounded-full px-2 py-0.5 flex items-center gap-1"><Zap className="w-2.5 h-2.5" />Auto</span>}
                  <div className="flex-1" />
                  {!acked.has(a.id) && (
                    <button onClick={() => { setAcked(x => new Set(x).add(a.id)); log('Ack', a.title, 'Acknowledged') }} className="text-[11px] font-semibold text-gray-500 hover:text-gray-900 flex items-center gap-1"><Check className="w-3.5 h-3.5" />Ack</button>
                  )}
                </div>
                <p className="text-[13px] font-semibold text-gray-900 mt-1.5">{a.title}</p>
                <p className="text-[11.5px] text-gray-500">{a.detail}</p>
                <div className="flex gap-2 mt-2">
                  {a.paga && (modeOf(a.id).autoPaga
                    ? (cancelled.has(a.id)
                      ? <span className="text-[11px] font-semibold text-gray-400 px-1 py-1">Auto PAGA cancelled</span>
                      : <button onClick={() => { setCancelled(x => new Set(x).add(a.id)); log('PAGA', `[${a.paga!.zone}] ${a.title}`, `Automatic broadcast cancelled (${modeOf(a.id).ce!.id})`) }} className="text-[11px] font-bold text-white bg-[#0C2A1F] rounded-lg px-2.5 py-1 flex items-center gap-1"><Megaphone className="w-3 h-3 text-[#00D15A]" /> Auto PAGA sent · Cancel</button>)
                    : <button onClick={() => load(a)} className="text-[11px] font-bold text-[#0C2A1F] bg-[#00D15A]/15 rounded-lg px-2.5 py-1 flex items-center gap-1"><Megaphone className="w-3 h-3" /> PAGA</button>)}
                  {FEATURES.ai && <button onClick={() => askWm(`Alert: ${a.title}. ${a.detail} What should the control room do now?`)} className="text-[11px] font-semibold text-gray-500 bg-slate-100 rounded-lg px-2.5 py-1 flex items-center gap-1"><Sparkles className="w-3 h-3" /> Ask AI</button>}
                </div>
              </div>
            ))}
          </div>
        </Card>

        {/* PAGA console */}
        <Card tone="mint" className="xl:col-span-7" title={<span className="flex items-center gap-2"><Megaphone className="w-4 h-4" /> PAGA announcement console</span>}
          subtitle={autoOn ? 'Tyco ACE 100 · pre-recorded messages by zone, triggered by dry contacts or a network interface (TBC). Manual broadcasts need approval; C&E rows set to automatic broadcast on their own.' : 'Tyco ACE 100 · pre-recorded messages by zone, triggered by dry contacts or a network interface (TBC). Every broadcast requires operator approval.'}>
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
              onClick={() => { log('PAGA', `[${zone}] ${en.slice(0, 90)}…`, 'Broadcast EN → HI → AR (PAGA trigger)'); setSelected(null); setEn(''); setHi(''); setAr('') }}
              className="h-10 px-4 rounded-xl bg-[#0C2A1F] text-white text-[12.5px] font-bold disabled:opacity-40 flex items-center gap-2"><Megaphone className="w-4 h-4" /> Approve & broadcast</button>
          </div>
          <p className="mt-2 text-[10.5px] text-gray-400">Sequence: chime → English → Hindi → Arabic, repeated twice. Live integration subject to interface, logic and cybersecurity approval.</p>
        </Card>
      </div>

      {/* Access control */}
      <Card title={<span className="flex items-center gap-2"><Lock className="w-4 h-4" /> Access control · Red Zone boom barrier</span>}
        subtitle={autoOn ? 'Honeywell EBI R600 · BACnet or Modbus over Ethernet/IP. Red Zone boom barrier today; Security Gates 1, 2 and the Sulphur gate can be added. Rows set to automatic in the approved C&E execute on their own and can be released by the operator; all others need approval.' : 'Honeywell EBI R600 · BACnet or Modbus over Ethernet/IP. Red Zone boom barrier today; Security Gates 1, 2 and the Sulphur gate can be added. No barrier or access action happens without operator approval.'}>
        {accessAlerts.length === 0 ? <p className="text-[12px] text-gray-400">No restriction suggested at this time.</p> : (
          <div className="grid md:grid-cols-2 xl:grid-cols-3 gap-3">
            {accessAlerts.map(a => {
              const d = decisions[a.id]
              const m = modeOf(a.id)
              return (
                <div key={a.id} className={cn('rounded-2xl ring-1 p-4', m.autoAccess ? 'ring-[#0C2A1F]/20 bg-slate-50' : 'ring-slate-100')}>
                  <div className="flex items-center gap-2"><ShieldAlert className="w-4 h-4 text-red-500" /><p className="text-[13px] font-bold text-gray-900">{a.access!.action}</p>{m.ce && <span className="ml-auto text-[10px] font-bold text-gray-400">{m.ce.id}</span>}</div>
                  <p className="text-[11.5px] text-gray-500 mt-1">Target: <b>{a.access!.target}</b></p>
                  <p className="text-[11.5px] text-gray-500">Reason: {a.title}</p>
                  {m.autoAccess ? (
                    released.has(a.id)
                      ? <p className="mt-3 text-[12px] font-bold text-gray-500">Released by operator override</p>
                      : <div className="mt-3 flex items-center gap-2">
                          <p className="text-[12px] font-bold text-[#0C2A1F] flex items-center gap-1"><Zap className="w-3.5 h-3.5 text-[#00A847]" />Executed automatically</p>
                          <button onClick={() => { setReleased(x => new Set(x).add(a.id)); log('Access', `${a.access!.action} — ${a.access!.target}`, `Released by operator override (${m.ce!.id})`) }}
                            className="ml-auto h-8 px-3 rounded-lg bg-white ring-1 ring-slate-200 text-[11.5px] font-bold flex items-center gap-1"><Unlock className="w-3.5 h-3.5" />Release</button>
                        </div>
                  ) : d ? (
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

      {FEATURES.ncm && <NcmCard onPaga={load} log={log} />}

      <Card title={<span className="flex items-center gap-2"><ScrollText className="w-4 h-4" /> Audit trail</span>} subtitle="Write-once log of approvals, automatic actions and overrides, kept in the on-site data store and reports.">
        {audit.length + autoAudit.length === 0 ? <p className="text-[12px] text-gray-400">No actions yet.</p> : (
          <table className="w-full text-[12px]">
            <thead><tr className="text-left text-[10px] uppercase text-gray-400"><th className="py-2">Time</th><th>Type</th><th>Action</th><th>By</th><th>Result</th></tr></thead>
            <tbody>{[...autoAudit, ...audit].map(e => <tr key={e.id} className="border-t border-slate-100"><td className="py-2 tabular-nums whitespace-nowrap">{timeLabel(e.at)}</td><td className="font-bold">{e.kind}</td><td className="text-gray-700">{e.text}</td><td className={cn(e.auto && 'font-semibold text-[#00804A]')}>{e.by}</td><td className="text-gray-500">{e.result}</td></tr>)}</tbody>
          </table>
        )}
      </Card>
    </div>
  )
}
