'use client'

import { useEffect, useRef, useState } from 'react'
import maplibregl, { type GeoJSONSource, type Map as MLMap } from 'maplibre-gl'
import 'maplibre-gl/dist/maplibre-gl.css'
import { ABU_DHABI_CITY, ROUTES, ROAD_NETWORK, SITE, kmFromSite, offset, smoothPath, DEFAULT_ZONE_CONTROLS } from '@/lib/wm/config'
import { stormAt, behindFront, STORM } from '@/lib/wm/storm'
import type { Snapshot } from '@/lib/wm/snapshot'
import { cached, fetchWeatherGrid, type WeatherGrid } from '@/lib/weather/open-meteo'
import { DECISION_STYLE } from './ui'
import { useWm } from '@/lib/wm/context'

const STYLE = 'https://tiles.openfreemap.org/styles/dark'
const LNG0 = 50.6, LNG1 = 57.0, LAT0 = 21.4, LAT1 = 26.6, STEP = 0.12

type FC = GeoJSON.FeatureCollection

function cell(lng: number, lat: number, s: number): GeoJSON.Polygon {
  const h = s / 2
  return { type: 'Polygon', coordinates: [[[lng - h, lat - h], [lng + h, lat - h], [lng + h, lat + h], [lng - h, lat + h], [lng - h, lat - h]]] }
}

function stormGrid(h: number): FC {
  const features: GeoJSON.Feature[] = []
  for (let lat = LAT0; lat <= LAT1; lat += STEP) {
    for (let lng = LNG0; lng <= LNG1; lng += STEP) {
      const k = kmFromSite(lat, lng)
      const d = stormAt(k.east, k.north, h).dust
      if (d > 220) features.push({ type: 'Feature', properties: { dust: Math.round(d) }, geometry: cell(lng, lat, STEP) })
    }
  }
  return { type: 'FeatureCollection', features }
}

function liveGrid(g: WeatherGrid | null, h: number): FC {
  if (!g) return { type: 'FeatureCollection', features: [] }
  return {
    type: 'FeatureCollection',
    features: g.cells.map(c => ({ type: 'Feature', properties: { dust: Math.round(c.hours[h]?.dust ?? 0) }, geometry: cell(c.lng, c.lat, g.step) })),
  }
}

function frontLine(h: number): FC {
  // points where behindFront == 0, i.e. along the front (perpendicular to motion)
  const coords: [number, number][] = []
  for (let t = -400; t <= 400; t += 20) {
    const ux = Math.sin(((STORM.fromDeg + 180) * Math.PI) / 180), uy = Math.cos(((STORM.fromDeg + 180) * Math.PI) / 180)
    const front = STORM.speedKmh * (h - STORM.arrivalHour)
    const east = ux * front + -uy * t, north = uy * front + ux * t
    const p = offset(east, north)
    coords.push([p.lng, p.lat])
  }
  return { type: 'FeatureCollection', features: [{ type: 'Feature', properties: {}, geometry: { type: 'LineString', coordinates: coords } }] }
}

function windArrows(snap: Snapshot): FC {
  const lines: GeoJSON.Position[][] = []
  for (let lat = LAT0 + 0.3; lat <= LAT1; lat += 0.55) {
    for (let lng = LNG0 + 0.3; lng <= LNG1; lng += 0.55) {
      const k = kmFromSite(lat, lng)
      let dir = snap.plant.windDir, spd = snap.plant.windKmh
      if (snap.mode === 'storm') {
        const d = behindFront(k.east, k.north, snap.hour)
        if (d > -15 && d < STORM.coreKm + STORM.tailKm) { dir = STORM.fromDeg; spd = d < 25 ? 48 : 36 }
      }
      const to = ((dir + 180) * Math.PI) / 180
      const len = 0.08 + Math.min(spd, 60) / 300
      const ex = lng + Math.sin(to) * len, ey = lat + Math.cos(to) * len
      const back = (a: number) => [ex - Math.sin(to + a) * 0.06, ey - Math.cos(to + a) * 0.06]
      lines.push([[lng, lat], [ex, ey]], [back(0.5), [ex, ey], back(-0.5)])
    }
  }
  return { type: 'FeatureCollection', features: [{ type: 'Feature', properties: {}, geometry: { type: 'MultiLineString', coordinates: lines } }] }
}

function stationsFC(snap: Snapshot, dust: boolean): FC {
  return {
    type: 'FeatureCollection',
    features: snap.stations.map(s => {
      const p = offset(s.eastKm, s.northKm)
      return {
        type: 'Feature',
        properties: { id: s.id, color: s.stale ? '#94A3B8' : snap.mode === 'heat' || !dust ? DEFAULT_ZONE_CONTROLS[s.zone].color : s.visM < 200 ? (s.visM < 10 ? '#EF4444' : '#F59E0B') : '#00D15A' },
        geometry: { type: 'Point', coordinates: [p.lng, p.lat] },
      }
    }),
  }
}

function routesFC(snap: Snapshot): FC {
  // draw MAR last so the shared trunk shows the main road's status
  const order = [...ROUTES].sort((a, b) => (a.id === 'MAR' ? 1 : 0) - (b.id === 'MAR' ? 1 : 0))
  return {
    type: 'FeatureCollection',
    features: order.map(r => {
      const status = snap.routes.find(x => x.id === r.id)!
      return {
        type: 'Feature',
        properties: { color: DECISION_STYLE[status.decision].hex, trunk: 1 },
        geometry: {
          type: 'MultiLineString',
          coordinates: (ROAD_NETWORK[r.id] ?? []).map(path =>
            smoothPath(path).map(([e, n]) => { const p = offset(e, n); return [p.lng, p.lat] })),
        },
      }
    }),
  }
}

/** plant fence outline so the roads visibly start at the gates */
function plantFC(): FC {
  const ring = [[-0.86, -0.68], [0.86, -0.68], [0.86, 0.68], [-0.86, 0.68], [-0.86, -0.68]]
    .map(([e, n]) => { const p = offset(e, n); return [p.lng, p.lat] })
  return { type: 'FeatureCollection', features: [{ type: 'Feature', properties: {}, geometry: { type: 'Polygon', coordinates: [ring] } }] }
}

const CAPTIONS = [
  { t: 0,    title: 'United Arab Emirates', sub: 'Heatguard Weather Monitoring' },
  { t: 2100, title: 'Abu Dhabi', sub: 'Emirate & capital' },
  { t: 4900, title: 'Al Dhafra Region', sub: 'Desert Gas Plant · 13 weather stations' },
]
/** when the map hands over to the 3D twin (ms) — the twin cross-fades in as the map lands */
export const INTRO_HANDOFF_MS = 7900

export default function RegionMap({ snap, intro, introKey, onIntroDone, interactive, focus = 'region' }: {
  snap: Snapshot; intro: boolean; introKey: number; onIntroDone: () => void; interactive: boolean; focus?: 'region' | 'site'
}) {
  const el = useRef<HTMLDivElement>(null)
  const map = useRef<MLMap | null>(null)
  const ready = useRef(false)
  const [caption, setCaption] = useState<number>(-1)
  const [grid, setGrid] = useState<WeatherGrid | null>(null)
  const snapRef = useRef(snap)
  snapRef.current = snap
  const { features } = useWm()
  const dustRef = useRef(features.dustStorm)
  dustRef.current = features.dustStorm

  // live dust grid (CAMS) for Live mode
  useEffect(() => {
    if (snap.mode !== 'live' || grid) return
    cached('wm:grid', () => fetchWeatherGrid(SITE.lat, SITE.lng, { size: 13, step: 0.4, hours: 72 })).then(setGrid).catch(() => {})
  }, [snap.mode, grid])

  useEffect(() => {
    if (!el.current) return
    const m = new maplibregl.Map({
      container: el.current,
      style: STYLE,
      center: [54.3, 24.2],
      zoom: 5.4,
      pitch: 0,
      attributionControl: { compact: true },
      interactive: true,
    })
    map.current = m
    const init = () => {
      if (ready.current) return
      m.addSource('dust', { type: 'geojson', data: { type: 'FeatureCollection', features: [] } })
      m.addLayer({ id: 'dust', type: 'fill', source: 'dust', paint: {
        'fill-color': ['interpolate', ['linear'], ['get', 'dust'], 150, '#E8C98F', 600, '#D9A25B', 2000, '#C07A3A', 6000, '#9C4F24', 14000, '#6E2A16'],
        'fill-opacity': ['interpolate', ['linear'], ['get', 'dust'], 150, 0.12, 1000, 0.42, 6000, 0.62, 14000, 0.75],
      } })
      m.addSource('front', { type: 'geojson', data: { type: 'FeatureCollection', features: [] } })
      m.addLayer({ id: 'front', type: 'line', source: 'front', paint: { 'line-color': '#FFB15C', 'line-width': 2.5, 'line-dasharray': [2, 1.5] } })
      m.addSource('wind', { type: 'geojson', data: { type: 'FeatureCollection', features: [] } })
      m.addLayer({ id: 'wind', type: 'line', source: 'wind', paint: { 'line-color': '#9FE8C2', 'line-width': 1.4, 'line-opacity': 0.75 } })
      m.addSource('plant', { type: 'geojson', data: plantFC() })
      m.addLayer({ id: 'plant-fill', type: 'fill', source: 'plant', paint: { 'fill-color': '#00D15A', 'fill-opacity': 0.12 } })
      m.addLayer({ id: 'plant-line', type: 'line', source: 'plant', paint: { 'line-color': '#00D15A', 'line-width': 1.5, 'line-opacity': 0.8 } })
      m.addSource('routes', { type: 'geojson', data: { type: 'FeatureCollection', features: [] } })
      // dark casing under the coloured line makes them read as roads
      m.addLayer({ id: 'routes-casing', type: 'line', source: 'routes', layout: { 'line-cap': 'round', 'line-join': 'round' }, paint: { 'line-color': '#0C2A1F', 'line-width': ['interpolate', ['linear'], ['zoom'], 7, 3, 11, 7] } })
      m.addLayer({ id: 'routes', type: 'line', source: 'routes', layout: { 'line-cap': 'round', 'line-join': 'round' }, paint: { 'line-color': ['get', 'color'], 'line-width': ['interpolate', ['linear'], ['zoom'], 7, 1.6, 11, 3.6] } })
      m.addSource('stations', { type: 'geojson', data: { type: 'FeatureCollection', features: [] } })
      m.addLayer({ id: 'stations', type: 'circle', source: 'stations', paint: { 'circle-radius': 6, 'circle-color': ['get', 'color'], 'circle-stroke-color': '#ffffff', 'circle-stroke-width': 2 } })
      m.addLayer({ id: 'station-labels', type: 'symbol', source: 'stations', minzoom: 9.5, layout: { 'text-field': ['get', 'id'], 'text-font': ['Noto Sans Bold'], 'text-size': 11, 'text-offset': [0, 1.3] }, paint: { 'text-color': '#ffffff', 'text-halo-color': '#0C2A1F', 'text-halo-width': 1.5 } })

      const dot = document.createElement('div')
      dot.innerHTML = '<span style="position:absolute;inset:-14px;border-radius:9999px;background:rgba(0,209,90,.25);animation:ping 1.6s cubic-bezier(0,0,.2,1) infinite"></span><span style="position:relative;display:block;width:14px;height:14px;border-radius:9999px;background:#00D15A;border:3px solid #fff;box-shadow:0 0 0 2px #0C2A1F"></span>'
      // fixed size; don't override maplibre's absolute positioning (an inline position:relative stretched it full-width)
      dot.style.width = '14px'; dot.style.height = '14px'
      new maplibregl.Marker({ element: dot }).setLngLat([SITE.lng, SITE.lat]).addTo(m)
      const city = document.createElement('div')
      city.innerHTML = '<span style="display:block;width:8px;height:8px;border-radius:9999px;background:#fff;box-shadow:0 0 0 3px rgba(255,255,255,.25)"></span>'
      new maplibregl.Marker({ element: city }).setLngLat([ABU_DHABI_CITY.lng, ABU_DHABI_CITY.lat]).addTo(m)

      ready.current = true
      update()
    }
    if (m.isStyleLoaded()) init(); else m.once('style.load', init)
    m.once('load', init)
    return () => { ready.current = false; m.remove(); map.current = null }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  function update() {
    const m = map.current
    if (!m || !ready.current) return
    const s = snapRef.current
    ;(m.getSource('dust') as GeoJSONSource).setData(s.mode === 'storm' ? stormGrid(s.hour) : s.mode === 'live' && dustRef.current ? liveGrid(grid, s.hour) : { type: 'FeatureCollection', features: [] })
    ;(m.getSource('front') as GeoJSONSource).setData(s.mode === 'storm' ? frontLine(s.hour) : { type: 'FeatureCollection', features: [] })
    ;(m.getSource('wind') as GeoJSONSource).setData(windArrows(s))
    ;(m.getSource('routes') as GeoJSONSource).setData(routesFC(s))
    ;(m.getSource('stations') as GeoJSONSource).setData(stationsFC(s, dustRef.current))
  }
  // eslint-disable-next-line react-hooks/exhaustive-deps
  useEffect(update, [snap, grid])

  /* cinematic intro: UAE → Abu Dhabi → plant */
  useEffect(() => {
    const m = map.current
    if (!m || !intro) return
    let cancelled = false
    const timers: ReturnType<typeof setTimeout>[] = []
    const run = () => {
      m.jumpTo({ center: [54.3, 24.2], zoom: 5.4, pitch: 0, bearing: 0 })
      CAPTIONS.forEach((c, i) => timers.push(setTimeout(() => !cancelled && setCaption(i), c.t)))
      // continuous motion: each flight starts as the previous one lands (no hold)
      timers.push(setTimeout(() => !cancelled && m.flyTo({ center: [ABU_DHABI_CITY.lng, ABU_DHABI_CITY.lat], zoom: 9.2, pitch: 40, bearing: -10, duration: 3000, curve: 1.3, essential: true }), 600))
      timers.push(setTimeout(() => !cancelled && m.flyTo({ center: [SITE.lng, SITE.lat], zoom: 13.2, pitch: 55, bearing: 0, duration: 4400, curve: 1.6, essential: true }), 3600))
      timers.push(setTimeout(() => { if (!cancelled) onIntroDone() }, INTRO_HANDOFF_MS))
    }
    run()
    return () => { cancelled = true; timers.forEach(clearTimeout) }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [introKey, intro])

  /* regional overview when not in intro */
  useEffect(() => {
    const m = map.current
    if (!m || intro) return
    const go = () => focus === 'site'
      ? m.jumpTo({ center: [SITE.lng - 0.01, SITE.lat - 0.005], zoom: 9.85, pitch: 0, bearing: 0 })
      : m.flyTo({ center: [53.9, 23.9], zoom: 7.1, pitch: 35, bearing: 0, duration: 1800, essential: true })
    go()
  }, [intro, focus])

  useEffect(() => {
    const m = map.current
    if (!m) return
    const h = interactive && !intro
    ;['dragPan', 'scrollZoom', 'dragRotate', 'touchZoomRotate', 'doubleClickZoom'].forEach(k => {
      const handler = (m as unknown as Record<string, { enable: () => void; disable: () => void }>)[k]
      if (h) handler.enable(); else handler.disable()
    })
  }, [interactive, intro])

  return (
    <div className="absolute inset-0">
      {/* maplibre's CSS forces position:relative on the map element, so size it from a wrapper */}
      <div className="absolute inset-0"><div ref={el} className="w-full h-full" /></div>
      <div className="pointer-events-none absolute inset-0 bg-gradient-to-b from-[#0C2A1F]/40 via-transparent to-[#0C2A1F]/60" />
      {intro && caption >= 0 && (
        <div className="pointer-events-none absolute inset-x-0 top-[30%] flex justify-center">
          <div key={caption} className="text-center wm-caption"
            style={{ animationDuration: `${((CAPTIONS[caption + 1]?.t ?? INTRO_HANDOFF_MS) - CAPTIONS[caption].t) / 1000}s` }}>
            <p className="text-[#00D15A] text-[12px] font-bold uppercase tracking-[0.35em]">{CAPTIONS[caption].sub}</p>
            <p className="text-white text-4xl md:text-6xl font-bold mt-2 drop-shadow-[0_4px_24px_rgba(0,0,0,0.6)]">{CAPTIONS[caption].title}</p>
          </div>
        </div>
      )}
    </div>
  )
}
