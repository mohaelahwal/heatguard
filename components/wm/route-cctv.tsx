'use client'

import Link from 'next/link'
import { useEffect, useState } from 'react'
import { X, Video, Clock, Sparkles, ChevronRight } from 'lucide-react'
import { cn } from '@/lib/utils'
import { useWm } from '@/lib/wm/context'
import { ROUTES } from '@/lib/wm/config'
import { formatVis } from '@/lib/wm/physics'
import type { CameraStatus } from '@/lib/wm/snapshot'
import { CameraFeed } from './camera-feed'
import { DecisionPill, DECISION_STYLE, timeLabel } from './ui'
import { askWm } from './ai-dock'

/** CCTV popup for one journey route. Follows the timeline live: the feed shows the
 *  sand-storm clip whenever the route is not GO, and the clear-view clip when it is. */
export function RouteCctvModal({ routeId, onClose }: { routeId: string; onClose: () => void }) {
  const { snapshot: s, settings, href } = useWm()
  const def = ROUTES.find(r => r.id === routeId)
  const [camIdx, setCamIdx] = useState(0)

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape') onClose() }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [onClose])

  if (!s || !def) return null
  const route = s.routes.find(r => r.id === routeId)!
  const cams = def.cameras.map(id => s.cameras.find(c => c.id === id)).filter(Boolean) as CameraStatus[]
  const raw = cams[Math.min(camIdx, cams.length - 1)]
  if (!raw) return null
  // the popup answers "can this route go?", so the feed follows the route's decision and limiting visibility
  const cam: CameraStatus = { ...raw, decision: route.decision, visM: Math.min(raw.visM, route.minVisM) }
  const night = (() => { const h = Number(s.time.slice(11, 13)); return h < 6 || h >= 19 })()

  return (
    <div className="fixed inset-0 z-[60] flex items-center justify-center p-4 bg-black/60 backdrop-blur-sm wm-fade-up" onClick={onClose}>
      <div className="w-full max-w-4xl rounded-3xl bg-[#0C2A1F] ring-1 ring-white/10 shadow-2xl overflow-hidden text-white" onClick={e => e.stopPropagation()}>
        <div className="flex items-start gap-3 px-5 pt-4 pb-3">
          <div className="w-9 h-9 rounded-xl bg-white/10 flex items-center justify-center shrink-0"><Video className="w-4.5 h-4.5 text-[#00D15A]" /></div>
          <div className="flex-1 min-w-0">
            <p className="text-[10px] uppercase tracking-wider text-white/50 font-bold">{route.id} · {route.km} km · {route.from} → {route.to}</p>
            <p className="text-[17px] font-bold leading-tight truncate">{route.name}</p>
          </div>
          <DecisionPill d={route.decision} />
          <button onClick={onClose} className="w-9 h-9 rounded-xl hover:bg-white/10 flex items-center justify-center" aria-label="Close"><X className="w-4.5 h-4.5" /></button>
        </div>

        <div className="px-5">
          <CameraFeed key={`${cam.id}-${route.decision === 'go'}`} cam={cam} url={settings.cameraUrls[cam.id]} time={s.time} night={night} large className="!rounded-2xl" />
        </div>

        {cams.length > 1 && (
          <div className="px-5 pt-3 flex gap-2">
            {cams.map((c, i) => (
              <button key={c.id} onClick={() => setCamIdx(i)}
                className={cn('px-3 py-1.5 rounded-xl text-[11px] font-semibold', i === camIdx ? 'bg-[#00D15A] text-[#0C2A1F]' : 'bg-white/10 text-white/70 hover:text-white')}>
                {c.id} · {c.name}
              </button>
            ))}
          </div>
        )}

        <div className="px-5 py-4 grid grid-cols-2 md:grid-cols-4 gap-2.5">
          <div className="rounded-2xl bg-white/5 px-3 py-2.5">
            <p className="text-[10px] uppercase tracking-wider text-white/50 font-bold">Lowest visibility</p>
            <p className="text-[18px] font-bold" style={{ color: DECISION_STYLE[route.decision].hex }}>{formatVis(route.minVisM)}</p>
            <p className="text-[10px] text-white/50 truncate">at {route.limiting}</p>
          </div>
          <div className="rounded-2xl bg-white/5 px-3 py-2.5">
            <p className="text-[10px] uppercase tracking-wider text-white/50 font-bold">Decision</p>
            <p className="text-[14px] font-bold mt-0.5">{route.decision === 'stop' ? 'No movement' : route.decision === 'caution' ? 'Convoy · lights · ≤ 20 km/h' : 'Normal driving'}</p>
          </div>
          <div className="rounded-2xl bg-white/5 px-3 py-2.5">
            <p className="text-[10px] uppercase tracking-wider text-white/50 font-bold flex items-center gap-1"><Clock className="w-3 h-3" /> Clears</p>
            <p className="text-[14px] font-bold mt-0.5">{route.decision === 'go' ? 'Clear now' : route.clearsInH ? `GO in ~${route.clearsInH} h` : 'Not in window'}</p>
            <p className="text-[10px] text-white/50">{timeLabel(s.time)}</p>
          </div>
          <div className="flex flex-col gap-1.5">
            <button onClick={() => { onClose(); askWm(`Can a team leave on the ${route.name} (${route.id}) now? Give the decision, the reason and when it clears.`) }}
              className="flex-1 flex items-center justify-center gap-1.5 rounded-xl bg-[#00D15A] text-[#0C2A1F] text-[11px] font-bold">
              <Sparkles className="w-3.5 h-3.5" /> Ask AI
            </button>
            <Link href={href('/wm/journeys')} className="flex-1 flex items-center justify-center gap-1 rounded-xl bg-white/10 text-[11px] font-semibold hover:bg-white/15">
              All cameras <ChevronRight className="w-3 h-3" />
            </Link>
          </div>
        </div>
      </div>
    </div>
  )
}
