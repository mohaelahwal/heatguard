'use client'

import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { usePathname } from 'next/navigation'
import { useChat } from '@ai-sdk/react'
import { DefaultChatTransport, type UIMessage } from 'ai'
import { Bot, Mic, Send, Sparkles, Square, Volume2, VolumeX, X, Loader2 } from 'lucide-react'
import { cn } from '@/lib/utils'
import { useWm, MODE_LABEL } from '@/lib/wm/context'
import { snapshotSummary, type Snapshot } from '@/lib/wm/snapshot'
import { formatVis } from '@/lib/wm/physics'
import { activeNav, navFor } from './shell'
import { OptionTag } from './ui'
import type { Features } from '@/lib/wm/config'

/* Open the dock from anywhere: askWm('question') */
export function askWm(question: string) {
  window.dispatchEvent(new CustomEvent('wm-ask', { detail: question }))
}

function outlook(strip: { snap: Snapshot }[], from: number, f: Features): string {
  const lines: string[] = []
  for (let i = from; i < strip.length; i += 2) {
    const s = strip[i].snap
    const extra = f.journeys ? `routes ${s.routes.map(r => `${r.id}:${r.decision}`).join(' ')} | min vis ${formatVis(s.plant.minVisM)} | ` : `air ${s.plant.ta}°C | `
    lines.push(`+${i - from}h ${s.time.slice(5, 16)}: ${extra}worst TWL ${s.plant.minTwl} ${s.plant.worstZone} | gust ${s.plant.gustKmh}${s.storm ? ` | ${s.storm.label}` : ''}`)
  }
  return lines.join('\n')
}

function textOf(m: UIMessage) {
  return m.parts.filter((p): p is { type: 'text'; text: string } => p.type === 'text').map(p => p.text).join('')
}

function render(text: string) {
  const esc = text.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
  return { __html: esc.replace(/\*\*(.+?)\*\*/g, '<strong>$1</strong>').replace(/\n/g, '<br/>') }
}

export function AiDock() {
  const pathname = usePathname()
  const { snapshot, strip, hour, mode, settings, features, edition } = useWm()
  const [open, setOpen] = useState(false)
  const [input, setInput] = useState('')
  const [language, setLanguage] = useState<'en' | 'ar'>('en')
  const [autoSpeak, setAutoSpeak] = useState(true)
  const [recording, setRecording] = useState(false)
  const [transcribing, setTranscribing] = useState(false)
  const [speaking, setSpeaking] = useState(false)
  const [voiceError, setVoiceError] = useState<string | null>(null)
  const speakNext = useRef(false)
  const audioRef = useRef<HTMLAudioElement | null>(null)
  const recRef = useRef<MediaRecorder | null>(null)
  const bottomRef = useRef<HTMLDivElement>(null)

  const transport = useMemo(() => new DefaultChatTransport({ api: '/api/wm/chat' }), [])
  const { messages, sendMessage, status, error, stop } = useChat({ transport })
  const busy = status === 'submitted' || status === 'streaming'

  const view = activeNav(navFor(features), pathname)?.label ?? 'Command Center'

  const ask = useCallback((text: string, fromVoice = false) => {
    const q = text.trim()
    if (!q || !snapshot) return
    speakNext.current = fromVoice || autoSpeak
    const limits = features.journeys ? `Journey limits: GO ≥ ${settings.thresholds.visGo} m, STOP < ${settings.thresholds.visStop} m. ` : ''
    const context = `${snapshotSummary(snapshot, `Selected time on the timeline`, features)}\n\nOUTLOOK (every 2 h from selected time):\n${outlook(strip, hour, features)}\n\nMode: ${MODE_LABEL[mode]}. ${limits}Crane gust stop ${settings.thresholds.craneGustStop} km/h.`
    sendMessage({ text: q }, { body: { snapshot: context, view, language, edition } })
    setInput('')
    setOpen(true)
  }, [snapshot, strip, hour, mode, settings.thresholds, view, language, autoSpeak, sendMessage, features, edition])

  // external "Ask AI" buttons
  useEffect(() => {
    const h = (e: Event) => ask(String((e as CustomEvent).detail ?? ''))
    window.addEventListener('wm-ask', h)
    return () => window.removeEventListener('wm-ask', h)
  }, [ask])

  useEffect(() => { bottomRef.current?.scrollIntoView({ behavior: 'smooth' }) }, [messages, busy])

  /* speak the reply once streaming finishes */
  const lastAssistant = [...messages].reverse().find(m => m.role === 'assistant')
  useEffect(() => {
    if (status !== 'ready' || !speakNext.current || !lastAssistant) return
    speakNext.current = false
    void speak(textOf(lastAssistant))
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [status])

  async function speak(text: string) {
    try {
      setSpeaking(true)
      const res = await fetch('/api/wm/speak', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ text, voice: settings.voice }) })
      if (!res.ok) throw new Error((await res.json().catch(() => ({}))).error ?? 'Speech failed')
      const url = URL.createObjectURL(await res.blob())
      audioRef.current?.pause()
      const audio = new Audio(url)
      audioRef.current = audio
      audio.onended = () => { setSpeaking(false); URL.revokeObjectURL(url) }
      await audio.play()
    } catch (e) {
      setSpeaking(false)
      setVoiceError(e instanceof Error ? e.message : 'Speech failed')
    }
  }

  function stopSpeaking() { audioRef.current?.pause(); setSpeaking(false) }

  async function toggleMic() {
    setVoiceError(null)
    if (recording) { recRef.current?.stop(); return }
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true })
      const rec = new MediaRecorder(stream)
      const chunks: BlobPart[] = []
      rec.ondataavailable = e => { if (e.data.size) chunks.push(e.data) }
      rec.onstop = async () => {
        stream.getTracks().forEach(t => t.stop())
        setRecording(false)
        const blob = new Blob(chunks, { type: rec.mimeType || 'audio/webm' })
        if (blob.size < 1500) return
        setTranscribing(true)
        try {
          const fd = new FormData()
          fd.append('audio', blob, 'speech.webm')
          const res = await fetch('/api/wm/transcribe', { method: 'POST', body: fd })
          const data = await res.json()
          if (!res.ok) throw new Error(data.error ?? 'Transcription failed')
          if (data.text) ask(data.text, true)
        } catch (e) {
          setVoiceError(e instanceof Error ? e.message : 'Transcription failed')
        } finally {
          setTranscribing(false)
        }
      }
      recRef.current = rec
      rec.start()
      setRecording(true)
      stopSpeaking()
    } catch {
      setVoiceError('Microphone permission denied or unavailable.')
    }
  }

  /* proactive suggestions from the current state */
  const suggestions = useMemo(() => {
    if (!snapshot) return []
    const out: string[] = []
    if (features.journeys) {
      const stopRoute = snapshot.routes.find(r => r.decision === 'stop')
      const cautionRoute = snapshot.routes.find(r => r.decision === 'caution')
      if (stopRoute) out.push(`When can convoys use the ${stopRoute.name} again?`)
      else if (cautionRoute) out.push(`Can a crew leave for ${cautionRoute.to} now?`)
      else out.push('Can teams leave for the west well pads now?')
    }
    if (snapshot.storm?.phase === 'approaching') out.push('How long until the dust storm hits and what should we prepare?')
    if (snapshot.plant.worstZone !== 'unrestricted') out.push(`What controls apply for the ${snapshot.plant.worstZone} TWL zone?`)
    else out.push('Which stations are closest to the Buffer zone today?')
    if (!features.journeys) out.push('Should the Red Zone boom barrier be restricted now?')
    if (features.h2sDrill) out.push('If there is an H2S release now, which muster point should we use?')
    out.push('Summarise the next 12 hours for the shift supervisor')
    out.push(language === 'ar' ? 'اكتب إعلان PAGA بالعربية للظروف الحالية' : 'Draft a PAGA announcement for current conditions')
    return out.slice(0, 5)
  }, [snapshot, language, features])

  const insight = snapshot && (() => {
    const stops = features.journeys ? snapshot.routes.filter(r => r.decision === 'stop') : []
    if (stops.length) return `${stops.length} route${stops.length > 1 ? 's' : ''} on STOP — lowest visibility ${formatVis(snapshot.plant.minVisM)}.`
    if (snapshot.storm?.phase === 'approaching') return snapshot.storm.label
    if (snapshot.plant.worstZone !== 'unrestricted') return `Heat stress: worst TWL ${snapshot.plant.minTwl} W/m² (${snapshot.plant.worstZone}).`
    return features.journeys ? 'All journeys GO and heat stress unrestricted.' : 'Heat stress unrestricted at all online stations.'
  })()

  const critical = snapshot?.alerts.some(a => a.severity === 'critical')

  return (
    <>
      {!open && (
        <button onClick={() => setOpen(true)} aria-label="Open HeatGuard AI"
          className="fixed bottom-5 right-5 z-50 h-14 pl-4 pr-5 rounded-full bg-[#0C2A1F] text-white shadow-2xl flex items-center gap-2.5 hover:scale-[1.03] transition-transform">
          <span className="relative flex">
            <Sparkles className="w-5 h-5 text-[#00D15A]" />
            {critical && <span className="absolute -top-1 -right-1 w-2.5 h-2.5 rounded-full bg-red-500 animate-ping" />}
          </span>
          <span className="text-[13px] font-semibold">Ask HeatGuard AI</span>
          <Mic className="w-4 h-4 text-white/60" />
        </button>
      )}

      {open && (
        <div className="fixed bottom-4 right-4 z-50 w-[min(420px,calc(100vw-2rem))] h-[min(640px,calc(100vh-2rem))] rounded-3xl bg-white shadow-2xl border border-slate-200 flex flex-col overflow-hidden">
          {/* header */}
          <div className="bg-[#0C2A1F] text-white px-4 py-3 flex items-center gap-3">
            <div className="w-9 h-9 rounded-xl bg-[#00D15A]/15 flex items-center justify-center"><Bot className="w-5 h-5 text-[#00D15A]" /></div>
            <div className="flex-1 min-w-0">
              <p className="text-[14px] font-bold leading-tight flex items-center gap-2">HeatGuard AI <OptionTag k="ai" dark /></p>
              <p className="text-[10px] text-[#00D15A] truncate">Weather Monitoring · {view}</p>
            </div>
            <button onClick={() => setLanguage(l => (l === 'en' ? 'ar' : 'en'))} className="text-[11px] font-bold px-2 py-1 rounded-lg bg-white/10 hover:bg-white/20" title="Reply language">
              {language === 'en' ? 'EN' : 'عربي'}
            </button>
            <button onClick={() => { setAutoSpeak(v => !v); if (speaking) stopSpeaking() }} className="w-8 h-8 rounded-lg hover:bg-white/10 flex items-center justify-center" title={autoSpeak ? 'Voice replies on' : 'Voice replies off'}>
              {autoSpeak ? <Volume2 className="w-4 h-4" /> : <VolumeX className="w-4 h-4 text-white/50" />}
            </button>
            <button onClick={() => setOpen(false)} className="w-8 h-8 rounded-lg hover:bg-white/10 flex items-center justify-center" aria-label="Close"><X className="w-4 h-4" /></button>
          </div>

          {/* insight */}
          {insight && (
            <div className="px-4 py-2 bg-emerald-50 border-b border-emerald-100 text-[11px] text-emerald-800 flex items-center gap-2">
              <Sparkles className="w-3.5 h-3.5 shrink-0" /><span className="truncate">{insight}</span>
            </div>
          )}

          {/* messages */}
          <div className="flex-1 overflow-y-auto px-4 py-4 space-y-3" dir={language === 'ar' ? 'auto' : undefined}>
            {messages.length === 0 && (
              <div className="text-[12px] text-gray-500 leading-relaxed">
                <p className="font-semibold text-gray-800 mb-1">Hi — I&apos;m watching all 13 stations{features.journeys ? ', 5 routes and 8 cameras' : ', the heat-stress zones and the safety actions'}.</p>
                <p>Ask me anything, or tap the mic and speak. I&apos;ll answer out loud.</p>
              </div>
            )}
            {messages.map(m => (
              <div key={m.id} className={cn('flex', m.role === 'user' ? 'justify-end' : 'justify-start')}>
                <div className={cn('max-w-[88%] rounded-2xl px-3.5 py-2.5 text-[12.5px] leading-relaxed',
                  m.role === 'user' ? 'bg-[#00D15A] text-white rounded-br-md' : 'bg-slate-50 text-gray-800 rounded-bl-md')}
                  dir="auto" dangerouslySetInnerHTML={render(textOf(m))} />
              </div>
            ))}
            {busy && <div className="flex gap-1 px-2">{[0, 1, 2].map(i => <span key={i} className="w-1.5 h-1.5 rounded-full bg-gray-300 animate-bounce" style={{ animationDelay: `${i * 120}ms` }} />)}</div>}
            {error && <p className="text-[12px] text-red-600 bg-red-50 rounded-xl px-3 py-2">{error.message || 'AI error'}</p>}
            {voiceError && <p className="text-[12px] text-amber-700 bg-amber-50 rounded-xl px-3 py-2">{voiceError}</p>}
            <div ref={bottomRef} />
          </div>

          {/* suggestions */}
          {!busy && (
            <div className="px-3 pb-2 flex gap-1.5 overflow-x-auto">
              {suggestions.map(s => (
                <button key={s} onClick={() => ask(s)} dir="auto"
                  className="shrink-0 text-[11px] font-semibold text-[#0C2A1F] bg-[#00D15A]/10 hover:bg-[#00D15A]/20 rounded-full px-3 py-1.5 max-w-[260px] truncate">{s}</button>
              ))}
            </div>
          )}

          {/* input */}
          <div className="p-3 border-t border-slate-100 flex items-center gap-2">
            <button onClick={toggleMic} disabled={transcribing}
              className={cn('w-10 h-10 shrink-0 rounded-full flex items-center justify-center transition-colors',
                recording ? 'bg-red-500 text-white animate-pulse' : 'bg-[#0C2A1F] text-white hover:bg-[#123d2d]')}
              aria-label={recording ? 'Stop recording' : 'Speak'} title={recording ? 'Tap to send' : 'Tap and speak'}>
              {transcribing ? <Loader2 className="w-4 h-4 animate-spin" /> : recording ? <Square className="w-3.5 h-3.5" /> : <Mic className="w-4 h-4" />}
            </button>
            <form className="flex-1 flex items-center gap-2" onSubmit={e => { e.preventDefault(); ask(input) }}>
              <input value={input} onChange={e => setInput(e.target.value)} dir="auto"
                placeholder={recording ? 'Listening… tap ■ to send' : language === 'ar' ? (features.journeys ? 'اسأل عن الطقس أو الرؤية أو الرحلات…' : 'اسأل عن الطقس أو الإجهاد الحراري أو الإجراءات…') : features.journeys ? 'Ask about visibility, TWL, journeys…' : 'Ask about TWL, stations, PAGA, the barrier…'}
                className="flex-1 h-10 rounded-full bg-slate-50 border border-slate-200 px-4 text-[13px] outline-none focus:border-[#00D15A]" />
              {busy
                ? <button type="button" onClick={() => stop()} className="w-10 h-10 rounded-full bg-slate-100 flex items-center justify-center" aria-label="Stop"><Square className="w-3.5 h-3.5" /></button>
                : <button type="submit" disabled={!input.trim()} className="w-10 h-10 rounded-full bg-[#00D15A] text-white flex items-center justify-center disabled:opacity-40" aria-label="Send"><Send className="w-4 h-4" /></button>}
            </form>
            {speaking && <button onClick={stopSpeaking} className="text-[10px] font-semibold text-[#0C2A1F] bg-[#00D15A]/15 rounded-full px-2 py-1">■ voice</button>}
          </div>
        </div>
      )}
    </>
  )
}
