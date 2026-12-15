/* ──────────────────────────────────────────────────────────────────
   Builds the complete monitoring state for one hour:
   stations → TWL → routes → cameras → alerts → PAGA / access actions.
   Pure & deterministic: same inputs ⇒ same output (client and server).
────────────────────────────────────────────────────────────────── */
import {
  STATIONS, CAMERAS, ROUTES, MUSTER_POINTS, STALE_AFTER_MIN, EDITION_FEATURES,
  DEFAULT_THRESHOLDS, DEFAULT_ZONE_CONTROLS,
  type Thresholds, type TwlZone, type ZoneControl, type SensorKey, type Features,
} from './config'
import { wetBulb, estimateGlobe, twl, twlZone, visibilityFromDust, ZONE_RANK, compass, formatVis } from './physics'
import { stormAt, stormPhase, STORM } from './storm'
import type { BaseHour } from './weather'

export type Mode = 'live' | 'storm' | 'heat'
export type Decision = 'go' | 'caution' | 'stop'

export interface StationReading {
  id: string; name: string; area: string; model: string; sensors: SensorKey[]
  eastKm: number; northKm: number
  ta: number; rh: number; twb: number; tg: number; tgEstimated: boolean
  windKmh: number; gustKmh: number; windDir: number; pressure: number; solar: number
  visM: number; dust: number
  twl: number; zone: TwlZone
  stale: boolean; lastSeenMin: number
}

export interface RouteStatus {
  id: string; name: string; from: string; to: string; km: number
  minVisM: number; decision: Decision; limiting: string; clearsInH: number | null
}

export interface CameraStatus { id: string; name: string; route: string; facing: string; visM: number; dust: number; decision: Decision }

export type Severity = 'critical' | 'warning' | 'info'

export interface Alert {
  id: string
  severity: Severity
  category: 'TWL' | 'Visibility' | 'Wind' | 'Dust' | 'Comms' | 'Storm' | 'NCM'
  title: string
  detail: string
  paga?: { zone: string; en: string; hi: string; ar: string }
  access?: { action: string; target: string }
}

/* ── NCM weather warnings (heavy rain, high wind) ───────────────── */

export type NcmKind = 'wind' | 'rain'
export type NcmLevel = 'yellow' | 'orange' | 'red'

export interface NcmWarning {
  id: string
  kind: NcmKind
  level: NcmLevel
  /** site-local "YYYY-MM-DDTHH:mm" */
  from: string
  to: string
  /** e.g. "gusts up to 78 km/h" */
  peak: string
  /** forecast = raised from the site forecast in NCM format; operator = NCM bulletin entered in the control room */
  source: 'forecast' | 'operator'
}

export const NCM_LEVEL_LABEL: Record<NcmLevel, string> = { yellow: 'Yellow', orange: 'Orange', red: 'Red' }
export const NCM_KIND_LABEL: Record<NcmKind, string> = { wind: 'Strong winds', rain: 'Heavy rain / thunderstorms' }

const NCM_PAGA: Record<NcmKind, { en: string; ar: string; hi: string }> = {
  wind: {
    en: 'Attention all personnel. The National Center of Meteorology has issued a weather warning for strong winds in the Al Dhafra Region. Secure loose materials, stop work at height when instructed and drive with care.',
    ar: 'انتباه لجميع العاملين. أصدر المركز الوطني للأرصاد تحذيراً من رياح قوية في منطقة الظفرة. قوموا بتأمين المواد السائبة، وأوقفوا العمل على المرتفعات عند التوجيه، وقودوا بحذر.',
    hi: 'सभी कर्मी ध्यान दें। राष्ट्रीय मौसम विज्ञान केंद्र ने अल धफ़रा क्षेत्र में तेज़ हवाओं की चेतावनी जारी की है। ढीली सामग्री सुरक्षित करें, निर्देश मिलने पर ऊँचाई पर काम बंद करें और सावधानी से वाहन चलाएँ।',
  },
  rain: {
    en: 'Attention all personnel. The National Center of Meteorology has issued a weather warning for heavy rain and possible thunderstorms. Keep away from low-lying areas and wadis, drive slowly and stay away from electrical equipment in the open.',
    ar: 'انتباه لجميع العاملين. أصدر المركز الوطني للأرصاد تحذيراً من أمطار غزيرة واحتمال حدوث عواصف رعدية. ابتعدوا عن المناطق المنخفضة والأودية، وقودوا ببطء، وابتعدوا عن المعدات الكهربائية في الأماكن المفتوحة.',
    hi: 'सभी कर्मी ध्यान दें। राष्ट्रीय मौसम विज्ञान केंद्र ने भारी बारिश और संभावित आंधी-तूफ़ान की चेतावनी जारी की है। निचले इलाकों और वादियों से दूर रहें, धीरे वाहन चलाएँ और खुले में बिजली के उपकरणों से दूर रहें।',
  },
}

/** Alert (with PAGA text) for an NCM warning; used for forecast-raised and operator-entered warnings alike. */
export function ncmAlert(w: NcmWarning): Alert {
  const span = `${w.from.slice(11, 16)}–${w.to.slice(11, 16)}`
  return {
    id: `ncm-${w.id}`,
    severity: w.level === 'red' ? 'critical' : w.level === 'orange' ? 'warning' : 'info',
    category: 'NCM',
    title: `NCM ${NCM_LEVEL_LABEL[w.level]} warning · ${NCM_KIND_LABEL[w.kind]}`,
    detail: `Al Dhafra Region · ${span} · ${w.peak}. ${w.kind === 'wind' ? 'Secure loose materials, review lifts and work at height, plan journeys.' : 'Avoid low-lying areas and wadis, review journeys and outdoor electrical work.'} Source: ${w.source === 'operator' ? 'NCM bulletin, entered by the control room' : 'site forecast, in NCM format until the NCM feed is connected'}.`,
    paga: { zone: 'Plant-wide', ...NCM_PAGA[w.kind] },
  }
}

const HEAVY_RAIN_CODES = new Set([65, 82, 95, 96, 99])
const RAIN_CODES = new Set([63, 81])

/** Raise NCM-format warnings from the site forecast: an event within the next 12 h, or one in progress. */
function ncmFromForecast(baseHours: BaseHour[], h: number, mode: Mode): NcmWarning[] {
  const gustAt = (k: number) => {
    const b = baseHours[k]
    let g = b.gustKmh * 1.1
    if (mode === 'storm') { const s = stormAt(0, 0, k); if (s.gustKmh != null) g = Math.max(g, s.gustKmh) }
    return g
  }
  const windLevel = (k: number): NcmLevel | null => {
    const g = gustAt(k)
    return g >= 85 ? 'red' : g >= 60 ? 'orange' : g >= 45 ? 'yellow' : null
  }
  const rainLevel = (k: number): NcmLevel | null => {
    const c = baseHours[k].code
    return HEAVY_RAIN_CODES.has(c) ? 'orange' : RAIN_CODES.has(c) ? 'yellow' : null
  }
  const rank: Record<NcmLevel, number> = { yellow: 1, orange: 2, red: 3 }
  const out: NcmWarning[] = []
  for (const [kind, levelAt] of [['wind', windLevel], ['rain', rainLevel]] as const) {
    let k0 = -1
    for (let k = h; k < Math.min(baseHours.length, h + 13); k++) if (levelAt(k)) { k0 = k; break }
    if (k0 < 0) continue
    let start = k0, end = k0
    while (start > 0 && levelAt(start - 1)) start--
    while (end < baseHours.length - 1 && levelAt(end + 1)) end++
    let level: NcmLevel = 'yellow', peak = 0
    for (let k = start; k <= end; k++) {
      const l = levelAt(k)!
      if (rank[l] > rank[level]) level = l
      if (kind === 'wind') peak = Math.max(peak, gustAt(k))
    }
    const to = baseHours[Math.min(baseHours.length - 1, end + 1)].time
    out.push({
      id: `${kind}-${baseHours[start].time.slice(0, 13)}`, kind, level,
      from: baseHours[start].time, to,
      peak: kind === 'wind' ? `gusts up to ${Math.round(peak)} km/h` : 'heavy rain possible',
      source: 'forecast',
    })
  }
  return out
}

export interface MusterStatus { id: string; name: string; status: 'upwind' | 'crosswind' | 'downwind' }

export interface Snapshot {
  hour: number
  time: string
  mode: Mode
  stations: StationReading[]
  plant: {
    ta: number; rh: number; windKmh: number; gustKmh: number; windDir: number
    minTwl: number; worstZone: TwlZone; minVisM: number; maxDust: number
    online: number; total: number
  }
  routes: RouteStatus[]
  cameras: CameraStatus[]
  alerts: Alert[]
  muster: MusterStatus[]
  storm: ReturnType<typeof stormPhase> | null
  ncm: NcmWarning[]
}

/* deterministic pseudo-random per id */
function seeded(id: string, salt: number): number {
  let h = 2166136261 ^ salt
  for (let i = 0; i < id.length; i++) h = Math.imul(h ^ id.charCodeAt(i), 16777619)
  return ((h >>> 0) % 10000) / 10000
}

export function decisionForVis(visM: number, t: Thresholds): Decision {
  if (visM < t.visStop) return 'stop'
  if (visM < t.visGo) return 'caution'
  return 'go'
}

function pointWeather(base: BaseHour, h: number, mode: Mode, eastKm: number, northKm: number, id: string) {
  const r1 = seeded(id, 1), r2 = seeded(id, 2), r3 = seeded(id, 3)
  const remote = Math.hypot(eastKm, northKm) > 2
  let ta = base.ta + (remote ? 0.3 + r1 * 1.1 : r1 * 0.5)
  let rh = Math.max(3, base.rh - (remote ? 1 + r2 * 3 : r2))
  let windKmh = base.windKmh * (0.85 + r3 * 0.35)
  let gustKmh = base.gustKmh * (0.85 + r3 * 0.35)
  let windDir = (base.windDir + (r1 - 0.5) * 20 + 360) % 360
  let solar = base.solar
  let dust = (base.dust ?? 80) * (0.9 + r2 * 0.4)
  let visM = Math.min(base.visM ?? 20000, visibilityFromDust(dust))

  if (mode === 'storm') {
    const s = stormAt(eastKm, northKm, h)
    dust = Math.max(dust, s.dust * (0.92 + r1 * 0.16))
    visM = Math.min(visM, visibilityFromDust(dust))
    if (s.windKmh != null) windKmh = s.windKmh * (0.9 + r3 * 0.2)
    if (s.gustKmh != null) gustKmh = s.gustKmh * (0.9 + r3 * 0.2)
    if (s.windDir != null) windDir = (s.windDir + (r2 - 0.5) * 16 + 360) % 360
    ta += s.dTa
    rh = Math.min(100, rh + s.dRh)
    solar *= s.solarFactor
  }
  return { ta, rh, windKmh, gustKmh, windDir, solar, dust, visM }
}

export function computeSnapshot(
  baseHours: BaseHour[],
  hour: number,
  mode: Mode,
  thresholds: Thresholds = DEFAULT_THRESHOLDS,
  zones: Record<TwlZone, ZoneControl> = DEFAULT_ZONE_CONTROLS,
  withClearance = true,
  features: Features = EDITION_FEATURES.scope,
): Snapshot {
  const h = Math.max(0, Math.min(baseHours.length - 1, hour))
  const base = baseHours[h]

  const stations: StationReading[] = STATIONS.map(st => {
    const w = pointWeather(base, h, mode, st.eastKm, st.northKm, st.id)
    const tgEstimated = !st.sensors.includes('globe')
    const tg = estimateGlobe(w.ta, st.sensors.includes('solar') ? w.solar : w.solar * 0.95, w.windKmh / 3.6)
    const value = twl({ ta: w.ta, rh: w.rh, windMs: w.windKmh / 3.6, tg })
    return {
      id: st.id, name: st.name, area: st.area, model: st.model, sensors: st.sensors,
      eastKm: st.eastKm, northKm: st.northKm,
      ta: round1(w.ta), rh: Math.round(w.rh), twb: round1(wetBulb(w.ta, w.rh)), tg: round1(tg), tgEstimated,
      windKmh: Math.round(w.windKmh), gustKmh: Math.round(w.gustKmh), windDir: Math.round(w.windDir),
      pressure: Math.round(base.pressure), solar: Math.round(w.solar),
      visM: Math.round(w.visM), dust: Math.round(w.dust),
      twl: value, zone: twlZone(value, zones),
      stale: st.lastSeenMin > STALE_AFTER_MIN, lastSeenMin: st.lastSeenMin,
    }
  })

  const plantSt = stations.filter(s => s.area === 'Main plant')
  const avg = (xs: number[]) => xs.reduce((a, b) => a + b, 0) / xs.length
  const live = stations.filter(s => !s.stale)
  const worst = live.reduce((a, b) => (ZONE_RANK[b.zone] > ZONE_RANK[a.zone] || (b.zone === a.zone && b.twl < a.twl) ? b : a))
  const plant = {
    ta: round1(avg(plantSt.map(s => s.ta))),
    rh: Math.round(avg(plantSt.map(s => s.rh))),
    windKmh: Math.round(avg(plantSt.map(s => s.windKmh))),
    gustKmh: Math.max(...plantSt.map(s => s.gustKmh)),
    windDir: plantSt[0].windDir,
    minTwl: worst.twl,
    worstZone: worst.zone,
    minVisM: Math.min(...live.map(s => s.visM)),
    maxDust: Math.max(...live.map(s => s.dust)),
    online: live.length,
    total: stations.length,
  }

  const cameras: CameraStatus[] = CAMERAS.map(c => {
    const w = pointWeather(base, h, mode, c.eastKm, c.northKm, c.id)
    return { id: c.id, name: c.name, route: c.route, facing: c.facing, visM: Math.round(w.visM), dust: Math.round(w.dust), decision: decisionForVis(w.visM, thresholds) }
  })

  const routeVis = (snapStations: StationReading[], snapCams: CameraStatus[], routeId: string) => {
    const r = ROUTES.find(x => x.id === routeId)!
    const pts = [
      ...snapStations.filter(s => r.stations.includes(s.id) && !s.stale).map(s => ({ name: s.id, vis: s.visM })),
      ...snapCams.filter(c => r.cameras.includes(c.id)).map(c => ({ name: c.id, vis: c.visM })),
    ]
    return pts.reduce((a, b) => (b.vis <= a.vis ? b : a), { name: '—', vis: 20001 })
  }

  const futures = new Map<number, Snapshot>()
  const futureAt = (k: number) => {
    if (!futures.has(k)) futures.set(k, computeSnapshot(baseHours, k, mode, thresholds, zones, false, features))
    return futures.get(k)!
  }

  const routes: RouteStatus[] = ROUTES.map(r => {
    const lim = routeVis(stations, cameras, r.id)
    const decision = decisionForVis(lim.vis, thresholds)
    let clearsInH: number | null = null
    if (withClearance && decision !== 'go') {
      for (let k = h + 1; k < baseHours.length; k++) {
        const future = futureAt(k)
        if (decisionForVis(routeVis(future.stations, future.cameras, r.id).vis, thresholds) === 'go') { clearsInH = k - h; break }
      }
    }
    return { id: r.id, name: r.name, from: r.from, to: r.to, km: r.km, minVisM: lim.vis, decision, limiting: lim.name, clearsInH }
  })

  /* H2S muster guidance from the plant wind direction */
  const downwind = (plant.windDir + 180) % 360
  const muster: MusterStatus[] = MUSTER_POINTS.map(m => {
    const bearing = (Math.atan2(m.eastKm, m.northKm) * 180) / Math.PI
    const diff = Math.abs((((bearing - downwind) % 360) + 540) % 360 - 180)
    return { id: m.id, name: m.name, status: diff < 60 ? 'downwind' : diff < 120 ? 'crosswind' : 'upwind' }
  })

  const storm = mode === 'storm' ? stormPhase(h) : null
  const ncm = features.ncm ? ncmFromForecast(baseHours, h, mode) : []
  const alerts = buildAlerts({ stations, routes, plant, storm, thresholds, ncm, features })

  return { hour: h, time: base.time, mode, stations, plant, routes, cameras, alerts, muster, storm, ncm }
}

/* ── Alerts + PAGA (EN/AR) + access-control suggestions ─────────── */

function buildAlerts(p: {
  stations: StationReading[]; routes: RouteStatus[]
  plant: Snapshot['plant']; storm: Snapshot['storm']; thresholds: Thresholds; ncm: NcmWarning[]; features: Features
}): Alert[] {
  const out: Alert[] = []
  const t = p.thresholds
  // the Red Zone boom barrier covers the whole main plant: one request, from the worst main-plant station
  const redZoneBy = p.stations.filter(s => !s.stale && s.zone === 'withdrawal' && s.area === 'Main plant')
    .sort((x, y) => x.twl - y.twl)[0]?.id

  for (const s of p.stations) {
    if (s.stale) {
      out.push({ id: `comms-${s.id}`, severity: 'warning', category: 'Comms', title: `${s.id} offline`, detail: `No data for ${s.lastSeenMin} min — ${s.model}. Excluded from decisions until restored.` })
      continue
    }
    if (s.zone === 'withdrawal') {
      out.push({
        id: `twl-w-${s.id}`, severity: 'critical', category: 'TWL',
        title: `${s.id} · TWL ${s.twl} W/m² — Withdrawal`,
        detail: `${s.name}: stop routine outdoor work; essential tasks only under heat-stress permit.`,
        paga: {
          zone: s.id,
          en: `Attention all personnel at ${s.id}. The thermal work limit has reached withdrawal level. Stop routine outdoor work and move to a cooled shelter. Drink water now.`,
          ar: `انتباه لجميع العاملين في ${s.id}. وصل حد العمل الحراري إلى مستوى الانسحاب. أوقفوا الأعمال الخارجية الروتينية وتوجهوا إلى مكان مكيّف. اشربوا الماء الآن.`,
          hi: `${s.id} पर सभी कर्मियों का ध्यान दें। थर्मल वर्क लिमिट निकासी स्तर पर पहुँच गई है। नियमित बाहरी काम बंद करें और ठंडे आश्रय में जाएँ। अभी पानी पिएँ।`,
        },
        access: s.area !== 'Main plant' ? { action: 'Restrict entry to heat-stress permit holders', target: `${s.id} work area` }
          : s.id === redZoneBy ? { action: 'Restrict entry to heat-stress permit holders', target: 'Red Zone boom barrier' } : undefined,
      })
    } else if (s.zone === 'buffer') {
      out.push({
        id: `twl-b-${s.id}`, severity: 'warning', category: 'TWL',
        title: `${s.id} · TWL ${s.twl} W/m² — Buffer`,
        detail: `${s.name}: 30/30 work-rest, buddy system, 1 L water per hour.`,
        paga: {
          zone: s.id,
          en: `Attention ${s.id}. Heat stress is high. Follow thirty-thirty work-rest cycles, work in pairs and drink one litre of water per hour.`,
          ar: `انتباه ${s.id}. الإجهاد الحراري مرتفع. التزموا بدورات عمل وراحة ثلاثين دقيقة لكل منهما، واعملوا في أزواج، واشربوا لتراً من الماء كل ساعة.`,
          hi: `${s.id} ध्यान दें। गर्मी का तनाव अधिक है। तीस मिनट काम और तीस मिनट आराम के चक्र का पालन करें, जोड़ी में काम करें और हर घंटे एक लीटर पानी पिएँ।`,
        },
      })
    }
  }

  for (const r of p.features.journeys ? p.routes : []) {
    if (r.decision === 'stop') {
      out.push({
        id: `vis-s-${r.id}`, severity: 'critical', category: 'Visibility',
        title: `Journey STOP · ${r.name}`,
        detail: `Visibility ${formatVis(r.minVisM)} at ${r.limiting} (limit ${t.visStop} m). No departures${r.clearsInH ? ` — expected to clear in ~${r.clearsInH} h` : ''}.`,
        paga: {
          zone: 'All drivers',
          en: `Attention all drivers. Visibility on the ${r.name} is below ${t.visStop} metres. All vehicle movement is suspended. Vehicles en route stop at the nearest safe refuge and report by radio.`,
          ar: `انتباه لجميع السائقين. مدى الرؤية على طريق ${r.id} أقل من ${t.visStop} أمتار. تم إيقاف جميع تحركات المركبات. على المركبات في الطريق التوقف في أقرب ملجأ آمن والإبلاغ عبر اللاسلكي.`,
          hi: `सभी ड्राइवर ध्यान दें। ${r.id} मार्ग पर दृश्यता ${t.visStop} मीटर से कम है। सभी वाहनों की आवाजाही रोक दी गई है। रास्ते में मौजूद वाहन निकटतम सुरक्षित स्थान पर रुकें और रेडियो से सूचना दें।`,
        },
        access: { action: 'Hold vehicle exit barrier', target: r.id === 'MAR' ? 'Red Zone boom barrier' : `Gate to ${r.to}` },
      })
    } else if (r.decision === 'caution') {
      out.push({
        id: `vis-c-${r.id}`, severity: 'warning', category: 'Visibility',
        title: `Journey CAUTION · ${r.name}`,
        detail: `Visibility ${formatVis(r.minVisM)} at ${r.limiting}. Convoy only, headlights on, max 20 km/h.`,
        paga: {
          zone: 'All drivers',
          en: `Attention drivers. Reduced visibility on the ${r.name}. Travel in convoy only, headlights on, maximum twenty kilometres per hour.`,
          ar: `انتباه للسائقين. انخفاض مدى الرؤية على طريق ${r.id}. التنقل ضمن قافلة فقط، مع تشغيل المصابيح الأمامية، وبسرعة لا تتجاوز عشرين كيلومتراً في الساعة.`,
          hi: `ड्राइवर ध्यान दें। ${r.id} मार्ग पर दृश्यता कम है। केवल काफ़िले में चलें, हेडलाइट चालू रखें, अधिकतम गति बीस किलोमीटर प्रति घंटा।`,
        },
      })
    }
  }

  if (p.plant.gustKmh >= t.craneGustStop) {
    out.push({
      id: 'wind-crane', severity: 'critical', category: 'Wind',
      title: `Gusts ${p.plant.gustKmh} km/h — lifting suspended`,
      detail: `Above crane limit ${t.craneGustStop} km/h. Secure loads and loose materials.`,
      paga: {
        zone: 'Main plant',
        en: 'Attention lifting crews. Wind gusts exceed the crane limit. Suspend all lifting operations and secure loose materials.',
        ar: 'انتباه لفرق الرفع. تجاوزت هبات الرياح الحد المسموح للرافعات. أوقفوا جميع عمليات الرفع وقوموا بتأمين المواد السائبة.',
        hi: 'लिफ्टिंग टीमें ध्यान दें। हवा के झोंके क्रेन की सीमा से अधिक हैं। सभी लिफ्टिंग कार्य रोकें और ढीली सामग्री सुरक्षित करें।',
      },
    })
  } else if (p.plant.gustKmh >= t.craneGustCaution) {
    out.push({ id: 'wind-crane-c', severity: 'warning', category: 'Wind', title: `Gusts ${p.plant.gustKmh} km/h — monitor lifts`, detail: `Approaching crane limit ${t.craneGustStop} km/h.` })
  }

  if (p.features.dustStorm && p.plant.maxDust >= t.dustStop) {
    out.push({
      id: 'dust-high', severity: 'warning', category: 'Dust',
      title: `Airborne dust ${p.plant.maxDust.toLocaleString()} µg/m³`,
      detail: 'FFP2 masks and goggles outdoors; limit exposure time.',
      paga: {
        zone: 'Plant-wide',
        en: 'Attention all personnel. Very high airborne dust. Wear dust masks and goggles outdoors and limit time outside.',
        ar: 'انتباه لجميع العاملين. نسبة الغبار في الهواء مرتفعة جداً. ارتدوا الكمامات والنظارات الواقية في الأماكن المفتوحة وقللوا مدة البقاء في الخارج.',
        hi: 'सभी कर्मी ध्यान दें। हवा में धूल बहुत अधिक है। बाहर धूल मास्क और सुरक्षा चश्मा पहनें और बाहर कम समय बिताएँ।',
      },
    })
  }

  if (p.features.dustStorm && p.storm && p.storm.phase === 'approaching' && p.storm.etaHours != null) {
    const n = Math.max(1, Math.round(p.storm.etaHours))
    out.push({
      id: 'storm-eta', severity: n <= 2 ? 'critical' : 'warning', category: 'Storm',
      title: `Dust storm ETA ${p.storm.etaHours.toFixed(1)} h`,
      detail: `Front ${p.storm.frontKm} km NW moving SE at ${STORM.speedKmh} km/h. Complete outdoor tasks, secure materials, plan journeys.`,
      paga: {
        zone: 'Plant-wide',
        en: `Attention all personnel. A dust storm is expected to reach the plant in about ${n} hour${n > 1 ? 's' : ''}. Secure loose materials, prepare dust masks and plan to complete outdoor tasks.`,
        ar: `انتباه لجميع العاملين. من المتوقع وصول عاصفة ترابية إلى المصنع خلال ${n} ساعات تقريباً. قوموا بتأمين المواد السائبة، وجهزوا الكمامات، وخططوا لإنهاء الأعمال الخارجية.`,
        hi: `सभी कर्मी ध्यान दें। लगभग ${n} घंटे में धूल भरी आँधी प्लांट तक पहुँचने की संभावना है। ढीली सामग्री सुरक्षित करें, धूल मास्क तैयार रखें और बाहरी काम पूरा करने की योजना बनाएँ।`,
      },
    })
  }

  for (const w of p.ncm) out.push(ncmAlert(w))

  return sortAlerts(out)
}

export function sortAlerts(out: Alert[]): Alert[] {
  const rank: Record<Severity, number> = { critical: 0, warning: 1, info: 2 }
  return [...out].sort((a, b) => rank[a.severity] - rank[b.severity])
}

function round1(x: number) { return Math.round(x * 10) / 10 }

/** Compact text summary for the AI assistant (only the modules of the current edition). */
export function snapshotSummary(s: Snapshot, label: string, f: Features = EDITION_FEATURES.scope): string {
  const st = s.stations.map(x =>
    `${x.id} (${x.area}${x.stale ? ', OFFLINE' : ''}): Ta ${x.ta}°C RH ${x.rh}% Twb ${x.twb} Tg ${x.tg}${x.tgEstimated ? ' est.' : ''} wind ${x.windKmh} km/h from ${compass(x.windDir)} gust ${x.gustKmh}${f.dustStorm ? ` vis ${formatVis(x.visM)} dust ${x.dust}` : ''} TWL ${x.twl} ${x.zone.toUpperCase()}`,
  ).join('\n')
  const routes = s.routes.map(r => `${r.id} ${r.name}: ${r.decision.toUpperCase()} (min vis ${formatVis(r.minVisM)} at ${r.limiting}${r.clearsInH ? `, clears in ~${r.clearsInH} h` : ''})`).join('\n')
  const alerts = s.alerts.map(a => `[${a.severity}] ${a.title} — ${a.detail}${a.access ? ` (access: ${a.access.target})` : ''}`).join('\n') || 'none'
  const muster = s.muster.map(m => `${m.name}: ${m.status}`).join(', ')
  const ncm = s.ncm.map(w => `${NCM_LEVEL_LABEL[w.level]} ${NCM_KIND_LABEL[w.kind]} ${w.from.slice(11, 16)}–${w.to.slice(11, 16)} (${w.peak}; ${w.source === 'operator' ? 'NCM bulletin entered by control room' : 'raised from site forecast'})`).join('; ') || 'none'
  return [
    `${label} · ${s.time} (site time) · mode ${s.mode.toUpperCase()}${s.storm ? ` · storm: ${s.storm.label}` : ''}`,
    `PLANT: Ta ${s.plant.ta}°C RH ${s.plant.rh}% wind ${s.plant.windKmh} km/h from ${compass(s.plant.windDir)} gust ${s.plant.gustKmh} · worst TWL ${s.plant.minTwl} (${s.plant.worstZone})${f.dustStorm ? ` · min vis ${formatVis(s.plant.minVisM)} · max dust ${s.plant.maxDust} µg/m³` : ''} · stations online ${s.plant.online}/${s.plant.total}`,
    `STATIONS:\n${st}`,
    ...(f.journeys ? [`ROUTES:\n${routes}`] : []),
    ...(f.h2sDrill ? [`H2S MUSTER (wind-based): ${muster}`] : []),
    ...(f.ncm ? [`NCM WEATHER WARNINGS: ${ncm}`] : []),
    `ALERTS:\n${alerts}`,
  ].join('\n')
}
