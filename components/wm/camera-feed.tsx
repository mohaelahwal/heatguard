'use client'

import { useEffect, useRef, useState } from 'react'
import { cn } from '@/lib/utils'
import type { CameraStatus } from '@/lib/wm/snapshot'
import { formatVis } from '@/lib/wm/physics'
import { demoClip } from '@/lib/wm/config'
import { useWm } from '@/lib/wm/context'
import { DecisionPill } from './ui'

type Kind = 'hls' | 'youtube' | 'vimeo' | 'video' | 'iframe' | 'sim'

function kind(url: string): Kind {
  if (url === 'sim') return 'sim'
  if (/\.m3u8(\?|$)/i.test(url)) return 'hls'
  if (/youtube\.com|youtu\.be/i.test(url)) return 'youtube'
  if (/vimeo\.com/i.test(url)) return 'vimeo'
  if (/\.(mp4|webm|ogg|mov)(\?|$)/i.test(url)) return 'video'
  return 'iframe'
}

/** muted, looping, chrome-less embeds. `seed` staggers start points so cameras sharing a clip don't look identical. */
function youtubeEmbed(url: string, seed: number): string {
  const id = url.match(/(?:v=|youtu\.be\/|embed\/|live\/|shorts\/)([\w-]{11})/)?.[1]
  if (!id) return url
  const start = (seed * 7) % 40
  return `https://www.youtube-nocookie.com/embed/${id}?autoplay=1&mute=1&controls=0&loop=1&playlist=${id}&playsinline=1&rel=0&iv_load_policy=3&disablekb=1&fs=0&modestbranding=1&cc_load_policy=0&start=${start}&enablejsapi=1&origin=${encodeURIComponent(typeof window !== 'undefined' ? window.location.origin : '')}`
}
function vimeoEmbed(url: string, seed: number): string {
  const id = url.match(/vimeo\.com\/(?:video\/)?(\d+)/)?.[1]
  if (!id) return url
  return `https://player.vimeo.com/video/${id}?background=1&autoplay=1&loop=1&muted=1&autopause=0&dnt=1#t=${(seed * 5) % 20}s`
}

function HlsVideo({ url }: { url: string }) {
  const ref = useRef<HTMLVideoElement>(null)
  useEffect(() => {
    const v = ref.current
    if (!v) return
    if (v.canPlayType('application/vnd.apple.mpegurl')) { v.src = url; return }
    let hls: { destroy: () => void } | null = null
    import('hls.js').then(({ default: Hls }) => {
      if (!Hls.isSupported()) return
      const h = new Hls({ lowLatencyMode: true })
      h.loadSource(url); h.attachMedia(v); hls = h
    })
    return () => hls?.destroy()
  }, [url])
  return <video ref={ref} className="absolute inset-0 w-full h-full object-cover" autoPlay muted playsInline loop />
}

/* Procedural desert-road feed whose dust density follows the visibility */
function SimulatedFeed({ visM, seed, night }: { visM: number; seed: number; night: boolean }) {
  const ref = useRef<HTMLCanvasElement>(null)
  const visRef = useRef(visM)
  visRef.current = visM

  useEffect(() => {
    const c = ref.current
    if (!c) return
    const ctx = c.getContext('2d')!
    let raf = 0, last = 0, t = seed * 10
    const dens = { v: 0 }
    const particles = Array.from({ length: 260 }, () => ({ x: Math.random(), y: Math.random(), s: 0.3 + Math.random(), v: 0.5 + Math.random() }))
    const resize = () => { c.width = c.clientWidth * Math.min(2, devicePixelRatio); c.height = c.clientHeight * Math.min(2, devicePixelRatio) }
    resize()
    const ro = new ResizeObserver(resize); ro.observe(c)

    const draw = (now: number) => {
      raf = requestAnimationFrame(draw)
      if (now - last < 45) return
      const dt = Math.min(0.1, (now - last) / 1000); last = now; t += dt
      const W = c.width, H = c.height, hz = H * 0.42
      const target = Math.pow(Math.max(0, Math.min(1, 1 - Math.log10(Math.max(2, visRef.current)) / Math.log10(20000))), 0.8)
      dens.v += (target - dens.v) * 0.05
      const d = dens.v

      // sky + ground
      const sky = ctx.createLinearGradient(0, 0, 0, hz)
      sky.addColorStop(0, night ? '#0B1422' : '#9FC3DD'); sky.addColorStop(1, night ? '#1A2433' : '#E6DCC8')
      ctx.fillStyle = sky; ctx.fillRect(0, 0, W, hz)
      const gr = ctx.createLinearGradient(0, hz, 0, H)
      gr.addColorStop(0, night ? '#2A241C' : '#D9BF94'); gr.addColorStop(1, night ? '#1A160F' : '#C7A672')
      ctx.fillStyle = gr; ctx.fillRect(0, hz, W, H - hz)

      // road
      const vx = W * (0.5 + Math.sin(seed) * 0.08)
      ctx.fillStyle = night ? '#1E1E1E' : '#6F675E'
      ctx.beginPath(); ctx.moveTo(vx - 2, hz); ctx.lineTo(vx + 2, hz); ctx.lineTo(W * 0.92, H); ctx.lineTo(W * 0.08, H); ctx.closePath(); ctx.fill()
      // dashed centre line
      ctx.strokeStyle = night ? '#9a8f6a' : '#EDE3C5'; ctx.lineWidth = Math.max(1, W * 0.004)
      for (let i = 0; i < 14; i++) {
        const z = ((i / 14 + t * 0.12) % 1)
        const z2 = Math.min(1, z + 0.03)
        const y1 = hz + (H - hz) * z * z, y2 = hz + (H - hz) * z2 * z2
        ctx.beginPath(); ctx.moveTo(vx + (W * 0.5 - vx) * z * z, y1); ctx.lineTo(vx + (W * 0.5 - vx) * z2 * z2, y2); ctx.stroke()
      }
      // poles
      for (let i = 0; i < 7; i++) {
        const z = ((i / 7 + t * 0.12) % 1) ** 2
        const x = vx + (W * 1.02 - vx) * z, y = hz + (H - hz) * z
        const h = 6 + z * H * 0.5
        ctx.globalAlpha = Math.max(0, 1 - d * (1.4 - z))
        ctx.fillStyle = '#3d3a36'; ctx.fillRect(x, y - h, Math.max(1, z * 6), h)
      }
      ctx.globalAlpha = 1
      // a vehicle with headlights occasionally
      const carZ = ((t * 0.05 + seed) % 1)
      if (carZ < 0.7) {
        const z = carZ ** 2, x = vx + (W * 0.42 - vx) * z, y = hz + (H - hz) * z, s = 4 + z * 50
        ctx.globalAlpha = Math.max(0, 1 - d * (1.3 - z))
        ctx.fillStyle = '#e8e8e8'; ctx.fillRect(x - s, y - s * 0.9, s * 2, s * 0.9)
        ctx.globalAlpha = 1
        if (night || d > 0.5) {
          const glow = ctx.createRadialGradient(x, y - s * 0.3, 0, x, y - s * 0.3, s * 2.5)
          glow.addColorStop(0, 'rgba(255,240,200,0.9)'); glow.addColorStop(1, 'rgba(255,240,200,0)')
          ctx.fillStyle = glow; ctx.fillRect(x - s * 3, y - s * 3, s * 6, s * 6)
        }
      }
      // dust veil
      ctx.fillStyle = `rgba(${night ? '70,55,40' : '196,154,100'},${Math.min(0.97, d * 1.05)})`
      ctx.fillRect(0, 0, W, H)
      // blowing particles
      ctx.fillStyle = night ? 'rgba(200,180,150,0.35)' : 'rgba(255,235,200,0.45)'
      const n = Math.floor(particles.length * d)
      for (let i = 0; i < n; i++) {
        const p = particles[i]
        p.x += p.v * dt * 0.6; if (p.x > 1) { p.x = 0; p.y = Math.random() }
        ctx.fillRect(p.x * W, p.y * H, p.s * W * 0.012, p.s * 1.2)
      }
      // sensor grain
      for (let i = 0; i < 120; i++) { ctx.fillStyle = `rgba(255,255,255,${Math.random() * 0.06})`; ctx.fillRect(Math.random() * W, Math.random() * H, 2, 2) }
    }
    raf = requestAnimationFrame(draw)
    return () => { cancelAnimationFrame(raf); ro.disconnect() }
  }, [seed, night])

  return <canvas ref={ref} className="absolute inset-0 w-full h-full" />
}

/* poster frames shown instantly while (or instead of) loading a player */
const VIMEO_THUMBS: Record<string, string> = {
  '3406083': 'https://i.vimeocdn.com/video/2872158-2e7279523faffb2f3437d61dd7130a8039490434dc95763c254c70b23b30053f-d_640',
}
function posterFor(url: string, k: Kind): string | null {
  if (k === 'youtube') {
    const id = url.match(/(?:v=|youtu\.be\/|embed\/|live\/|shorts\/)([\w-]{11})/)?.[1]
    return id ? `https://i.ytimg.com/vi/${id}/hqdefault.jpg` : null
  }
  if (k === 'vimeo') return VIMEO_THUMBS[url.match(/vimeo\.com\/(?:video\/)?(\d+)/)?.[1] ?? ''] ?? null
  return null
}

/** Embedded player that doesn't block the page:
 *  poster instantly → player only once on screen (staggered) → cross-fade when it starts. */
function LazyEmbed({ src, k, seed, title, posterOnly }: { src: string; k: Kind; seed: number; title: string; posterOnly: boolean }) {
  const box = useRef<HTMLDivElement>(null)
  const frame = useRef<HTMLIFrameElement>(null)
  const [mount, setMount] = useState(false)
  const [ready, setReady] = useState(false)
  const poster = posterFor(src, k)

  useEffect(() => {
    setReady(false)
    if (posterOnly) return
    const el = box.current
    if (!el) return
    let t: ReturnType<typeof setTimeout> | undefined
    const io = new IntersectionObserver(([e]) => {
      if (e.isIntersecting) { t = setTimeout(() => setMount(true), (seed % 8) * 180); io.disconnect() }
    }, { rootMargin: '200px' })
    io.observe(el)
    return () => { io.disconnect(); if (t) clearTimeout(t) }
  }, [src, posterOnly, seed])

  // YouTube: keep the poster on top until the player reports PLAYING, so its start-up
  // overlay (big pause / next / previous buttons) is never visible
  useEffect(() => {
    if (k !== 'youtube' || !mount) return
    const onMsg = (e: MessageEvent) => {
      if (e.source !== frame.current?.contentWindow || typeof e.data !== 'string') return
      try {
        const d = JSON.parse(e.data)
        if (d?.info?.playerState === 1 || (d?.event === 'onStateChange' && d?.info === 1)) setTimeout(() => setReady(true), 400)
      } catch { /* not a player message */ }
    }
    window.addEventListener('message', onMsg)
    return () => window.removeEventListener('message', onMsg)
  }, [k, mount])

  const embed = k === 'youtube' ? youtubeEmbed(src, seed) : k === 'vimeo' ? vimeoEmbed(src, seed) : src
  if (k === 'video') {
    return (
      <div ref={box} className="absolute inset-0 bg-black">
        {(mount || posterOnly) && (
          <video key={src} src={posterOnly ? `${src}#t=1` : src} muted playsInline loop autoPlay={!posterOnly} preload={posterOnly ? 'metadata' : 'auto'}
            onPlaying={() => setReady(true)} onLoadedData={() => posterOnly && setReady(true)}
            className={cn('absolute inset-0 w-full h-full object-cover transition-opacity duration-700', ready ? 'opacity-100' : 'opacity-0', posterOnly && 'wm-cam-drift')} />
        )}
      </div>
    )
  }
  return (
    <div ref={box} className="absolute inset-0">
      {poster && (
        // eslint-disable-next-line @next/next/no-img-element
        <img src={poster} alt="" loading="eager" decoding="async"
          className={cn('absolute inset-0 w-full h-full object-cover transition-opacity duration-700', k === 'youtube' && 'scale-[1.34]', ready && 'opacity-0', posterOnly && 'wm-cam-drift')} />
      )}
      {mount && !posterOnly && (
        <iframe key={src} ref={frame} src={embed}
          // slight over-scale crops the players' edge chrome; pointer-events off so clicks open our modal
          onLoad={() => {
            if (k === 'youtube') {
              // subscribe to player events; fall back to a timed reveal if the API stays silent
              frame.current?.contentWindow?.postMessage(JSON.stringify({ event: 'listening', id: seed, channel: 'widget' }), '*')
              setTimeout(() => setReady(true), 6000)
            } else setTimeout(() => setReady(true), 900)
          }}
          className={cn('absolute inset-0 w-full h-full pointer-events-none border-0 transition-opacity duration-700',
            k === 'youtube' && 'scale-[1.22]', k === 'vimeo' && 'scale-[1.04]', ready || !poster ? 'opacity-100' : 'opacity-0')}
          allow="autoplay; encrypted-media; picture-in-picture" title={title} />
      )}
    </div>
  )
}

export function CameraFeed({ cam, url, time, night, className, large = false, mini = false, onClick }: {
  cam: CameraStatus; url?: string; time: string; night: boolean; className?: string; large?: boolean; mini?: boolean; onClick?: () => void
}) {
  const { features } = useWm()
  const seed = Number(cam.id.replace(/\D/g, '')) || 1
  // no stream configured → demo footage that matches the conditions (dust clip below the GO limit)
  const src = url || demoClip(cam.id, cam.decision !== 'go')
  const k = kind(src)
  return (
    <div className={cn('relative overflow-hidden rounded-2xl bg-black aspect-video group', onClick && 'cursor-pointer', className)} onClick={onClick}>
      {k === 'sim' && <SimulatedFeed visM={cam.visM} seed={seed} night={night} />}
      {k === 'hls' && <HlsVideo url={src} />}
      {(k === 'youtube' || k === 'vimeo' || k === 'iframe' || k === 'video') && (
        // small route-card thumbnails use the poster only; the CCTV wall / pop-ups play the clip
        <LazyEmbed src={src} k={k} seed={seed} title={cam.name} posterOnly={mini} />
      )}
      {night && k !== 'sim' && <div className="absolute inset-0 bg-[#0B1422]/35 pointer-events-none" />}

      {/* overlay */}
      <div className="absolute inset-x-0 top-0 p-2.5 flex items-start justify-between bg-gradient-to-b from-black/60 to-transparent">
        <div className="leading-tight">
          <p className={cn('font-bold text-white', large ? 'text-[14px]' : mini ? 'text-[10px]' : 'text-[11px]')}>
            <span className="inline-block w-1.5 h-1.5 rounded-full bg-red-500 mr-1.5 animate-pulse align-middle" />{mini ? cam.id : `${cam.id} · ${cam.name}`}
          </p>
          {!mini && <p className="text-[9px] text-white/70 font-mono">{time.replace('T', ' ')} GST · {cam.facing}</p>}
        </div>
        {features.journeys && <DecisionPill d={cam.decision} />}
      </div>
      <div className="absolute inset-x-0 bottom-0 p-2.5 flex items-end justify-between bg-gradient-to-t from-black/60 to-transparent">
        {features.journeys
          ? <p className="text-white text-[11px]"><span className="text-white/60">Visibility</span> <b className={large ? 'text-lg' : ''}>{formatVis(cam.visM)}</b></p>
          : <p className="text-white/70 text-[10px] font-semibold">Honeywell DVM</p>}
        {!mini && <span className="text-[8.5px] font-bold tracking-wider text-white/80 bg-black/40 px-1.5 py-0.5 rounded">LIVE</span>}
      </div>
    </div>
  )
}
