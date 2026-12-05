'use client'

import { useEffect, useState } from 'react'
import { createPortal } from 'react-dom'
import { Info, X, FileCheck2, Sparkles } from 'lucide-react'
import { usePathname } from 'next/navigation'
import { pageInfoFor, type Feature } from '@/lib/wm/page-info'

function FeatureList({ items, tone }: { items: Feature[]; tone: 'doc' | 'extra' }) {
  return (
    <ul className="space-y-2">
      {items.map(f => (
        <li key={f.title} className={tone === 'doc' ? 'rounded-2xl bg-white ring-1 ring-[#BFEFD3] px-3.5 py-2.5' : 'rounded-2xl bg-white/[0.06] ring-1 ring-white/10 px-3.5 py-2.5'}>
          <div className="flex items-start justify-between gap-2">
            <p className={tone === 'doc' ? 'text-[12.5px] font-bold text-[#0C2A1F]' : 'text-[12.5px] font-bold text-white'}>{f.title}</p>
            {f.ref && <span className="shrink-0 text-[9.5px] font-bold text-[#00A847] bg-[#00D15A]/10 rounded-full px-1.5 py-0.5">{f.ref}</span>}
          </div>
          <p className={tone === 'doc' ? 'text-[11.5px] text-gray-600 mt-0.5 leading-snug' : 'text-[11.5px] text-white/65 mt-0.5 leading-snug'}>{f.desc}</p>
        </li>
      ))}
    </ul>
  )
}

/** "i" button next to the page title → features popup (document scope vs. added on top) */
export function PageInfoButton() {
  const pathname = usePathname()
  const info = pageInfoFor(pathname)
  const [open, setOpen] = useState(false)

  useEffect(() => {
    if (!open) return
    const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape') setOpen(false) }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [open])

  if (!info) return null
  return (
    <>
      <button onClick={() => setOpen(true)} aria-label={`About ${info.title}`} title="What's on this page"
        className="w-7 h-7 shrink-0 rounded-full bg-[#00D15A]/12 text-[#00A847] hover:bg-[#00D15A] hover:text-[#0C2A1F] flex items-center justify-center transition-colors">
        <Info className="w-4 h-4" />
      </button>
      {/* portal: the sticky header's backdrop-blur would otherwise trap position:fixed */}
      {open && createPortal(
        <div className="fixed inset-0 z-[70] flex items-center justify-center p-4 bg-black/50 backdrop-blur-sm wm-fade-up" onClick={() => setOpen(false)}>
          <div className="w-full max-w-4xl max-h-[88vh] overflow-y-auto rounded-3xl bg-white shadow-2xl" onClick={e => e.stopPropagation()}>
            <div className="relative px-6 pt-5 pb-4 bg-gradient-to-br from-[#0C2A1F] to-[#124232] text-white rounded-t-3xl">
              <p className="text-[10px] uppercase tracking-[0.25em] text-[#00D15A] font-bold">Page guide</p>
              <h2 className="text-xl font-bold mt-1">{info.title}</h2>
              <p className="text-[12.5px] text-white/70 mt-1 max-w-2xl">{info.intro}</p>
              <button onClick={() => setOpen(false)} aria-label="Close" className="absolute top-4 right-4 w-9 h-9 rounded-xl hover:bg-white/10 flex items-center justify-center"><X className="w-4.5 h-4.5" /></button>
            </div>
            <div className="grid md:grid-cols-2 gap-0">
              <div className="p-5 bg-gradient-to-br from-[#E9FBF1] to-[#F6FEF9]">
                <p className="flex items-center gap-2 text-[12px] font-bold uppercase tracking-wider text-[#0C2A1F] mb-3">
                  <FileCheck2 className="w-4 h-4 text-[#00A847]" /> Features from the document
                </p>
                <FeatureList items={info.doc} tone="doc" />
              </div>
              <div className="p-5 bg-[#0C2A1F] md:rounded-br-3xl rounded-b-3xl md:rounded-bl-none">
                <p className="flex items-center gap-2 text-[12px] font-bold uppercase tracking-wider text-[#00D15A] mb-3">
                  <Sparkles className="w-4 h-4" /> Added on top by HeatGuard
                </p>
                <FeatureList items={info.extra} tone="extra" />
              </div>
            </div>
          </div>
        </div>,
        document.body,
      )}
    </>
  )
}
