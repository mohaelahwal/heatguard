'use client'

import { useEffect, useState } from 'react'
import { createPortal } from 'react-dom'
import { Info, X, FileCheck2, PackagePlus, Layers } from 'lucide-react'
import { usePathname } from 'next/navigation'
import { cn } from '@/lib/utils'
import { OPTIONS } from '@/lib/wm/config'
import { useWm } from '@/lib/wm/context'
import { pageInfoFor, type Component, type Scope } from '@/lib/wm/page-info'

const GROUP: Record<Scope, { label: string; note: string; icon: typeof Info; head: string; box: string; card: string; title: string; desc: string }> = {
  required: {
    label: 'Required · base scope', note: 'From ADNOC’s answers (Q) and clarifications (C)', icon: FileCheck2,
    head: 'text-[#0C2A1F]', box: 'bg-gradient-to-br from-[#E9FBF1] to-[#F6FEF9]', card: 'bg-white ring-1 ring-[#BFEFD3]', title: 'text-[#0C2A1F]', desc: 'text-gray-600',
  },
  optional: {
    label: 'Optional · priced separately', note: 'Option number and delivery time', icon: PackagePlus,
    head: 'text-amber-900', box: 'bg-amber-50/70', card: 'bg-white ring-1 ring-amber-200', title: 'text-gray-900', desc: 'text-gray-600',
  },
  additional: {
    label: 'Additional · full platform', note: 'Outside the proposed scope', icon: Layers,
    head: 'text-sky-300', box: 'bg-[#0C2A1F]', card: 'bg-white/[0.06] ring-1 ring-white/10', title: 'text-white', desc: 'text-white/65',
  },
}

function Badge({ c }: { c: Component }) {
  if (c.scope === 'required') {
    return <span className="shrink-0 text-[9.5px] font-bold text-[#00A847] bg-[#00D15A]/10 rounded-full px-1.5 py-0.5 whitespace-nowrap">{c.ref ?? 'Platform'}</span>
  }
  if (c.scope === 'optional' && c.option) {
    const o = OPTIONS[c.option]
    return <span className="shrink-0 text-[9.5px] font-bold text-amber-800 bg-amber-100 rounded-full px-1.5 py-0.5 whitespace-nowrap">{o.code} · {o.days} days</span>
  }
  return <span className="shrink-0 text-[9.5px] font-bold text-sky-300 bg-sky-400/15 rounded-full px-1.5 py-0.5">Additional</span>
}

function Group({ scope, items }: { scope: Scope; items: Component[] }) {
  const g = GROUP[scope]
  return (
    <div className={cn('p-5', g.box)}>
      <p className={cn('flex items-center gap-2 text-[12px] font-bold uppercase tracking-wider', g.head)}>
        <g.icon className="w-4 h-4" /> {g.label}
      </p>
      <p className={cn('text-[10.5px] mb-3', scope === 'additional' ? 'text-white/45' : 'text-gray-400')}>{g.note}</p>
      <ul className="space-y-2">
        {items.map(c => (
          <li key={c.title} className={cn('rounded-2xl px-3.5 py-2.5', g.card)}>
            <div className="flex items-start justify-between gap-2">
              <p className={cn('text-[12.5px] font-bold', g.title)}>{c.title}</p>
              <Badge c={c} />
            </div>
            <p className={cn('text-[11.5px] mt-0.5 leading-snug', g.desc)}>{c.desc}</p>
          </li>
        ))}
      </ul>
    </div>
  )
}

/** "i" button next to the page title → every component on the page, tagged required / optional / additional */
export function PageInfoButton() {
  const pathname = usePathname()
  const { features, edition } = useWm()
  const info = pageInfoFor(pathname, features)
  const [open, setOpen] = useState(false)

  useEffect(() => {
    if (!open) return
    const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape') setOpen(false) }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [open])

  if (!info) return null
  const groups = (['required', 'optional', 'additional'] as Scope[])
    .map(scope => ({ scope, items: info.items.filter(i => i.scope === scope) }))
    .filter(g => g.items.length > 0)

  return (
    <>
      <button onClick={() => setOpen(true)} aria-label={`About ${info.title}`} title="Components on this page: required or optional"
        className="w-7 h-7 shrink-0 rounded-full bg-[#00D15A]/12 text-[#00A847] hover:bg-[#00D15A] hover:text-[#0C2A1F] flex items-center justify-center transition-colors">
        <Info className="w-4 h-4" />
      </button>
      {/* portal: the sticky header's backdrop-blur would otherwise trap position:fixed */}
      {open && createPortal(
        <div className="fixed inset-0 z-[70] flex items-center justify-center p-4 bg-black/50 backdrop-blur-sm wm-fade-up" onClick={() => setOpen(false)}>
          <div className={cn('w-full max-h-[88vh] overflow-y-auto rounded-3xl bg-white shadow-2xl', groups.length > 2 ? 'max-w-6xl' : 'max-w-4xl')} onClick={e => e.stopPropagation()}>
            <div className="relative px-6 pt-5 pb-4 bg-gradient-to-br from-[#0C2A1F] to-[#124232] text-white rounded-t-3xl">
              <p className="text-[10px] uppercase tracking-[0.25em] text-[#00D15A] font-bold">Page components{edition === 'full' ? ' · full platform' : ''}</p>
              <h2 className="text-xl font-bold mt-1">{info.title}</h2>
              <p className="text-[12.5px] text-white/70 mt-1 max-w-2xl">{info.intro}</p>
              <div className="flex flex-wrap gap-3 mt-2.5 text-[10.5px] text-white/60">
                <span className="flex items-center gap-1.5"><span className="w-2 h-2 rounded-full bg-[#00D15A]" /> Required: base scope</span>
                <span className="flex items-center gap-1.5"><span className="w-2 h-2 rounded-full bg-amber-400" /> Optional: O-1 Digital Twin · O-2 AI · O-3 CCTV · O-4 gates</span>
                {edition === 'full' && <span className="flex items-center gap-1.5"><span className="w-2 h-2 rounded-full bg-sky-400" /> Additional: outside the proposed scope</span>}
              </div>
              <button onClick={() => setOpen(false)} aria-label="Close" className="absolute top-4 right-4 w-9 h-9 rounded-xl hover:bg-white/10 flex items-center justify-center"><X className="w-4.5 h-4.5" /></button>
            </div>
            <div className={cn('grid overflow-hidden rounded-b-3xl', groups.length === 3 ? 'md:grid-cols-3' : groups.length === 2 ? 'md:grid-cols-2' : '')}>
              {groups.map(g => <Group key={g.scope} scope={g.scope} items={g.items} />)}
            </div>
          </div>
        </div>,
        document.body,
      )}
    </>
  )
}
