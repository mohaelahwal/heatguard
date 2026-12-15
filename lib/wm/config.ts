/* ──────────────────────────────────────────────────────────────────
   Heatguard Weather Monitoring — site configuration
   Desert gas plant, Al Dhafra Region, Abu Dhabi.
   Station / interface details follow ADNOC's infrastructure answers
   (10 Dec 2026) and clarifications (15 Dec 2026); items not yet
   confirmed are subject to the site survey.
────────────────────────────────────────────────────────────────── */

export const WM_NAME = 'Heatguard Weather Monitoring'
export const WM_SHORT = 'HG Weather Monitoring'
export const TZ = 'Asia/Dubai' // IANA zone for all of the UAE (incl. Abu Dhabi), UTC+4

export const SITE = {
  name: 'Desert Gas Plant',
  region: 'Al Dhafra Region · Abu Dhabi',
  lat: 23.40,
  lng: 53.62,
}

/* ── Editions ──────────────────────────────────────────────────────
   scope · /wm        the system as covered by ADNOC's infrastructure answers
                      (10 Dec 2026) and clarifications (15 Dec 2026), with the
                      optional Plant Digital Twin and AI assistant.
   full  · /wm/full   the complete platform: every module switched on.
   Modules outside the scope are switched off per edition, not deleted.  */
export type Edition = 'scope' | 'full'

export interface Features {
  ai: boolean          // AI assistant (dock, "Ask AI" buttons) · option O-2
  predictive: boolean  // Predictive & AI page
  journeys: boolean    // visibility-based journey control (needs visibility sensors)
  dustStorm: boolean   // dust-storm mode, visibility and airborne dust (no sensors at site)
  ncm: boolean         // NCM weather warnings
  beacons: boolean     // new field TWL beacons
  newSensors: boolean  // new black-globe / visibility / dust sensors
  h2sDrill: boolean    // wind-based muster guidance
}

export const EDITION_FEATURES: Record<Edition, Features> = {
  scope: { ai: true, predictive: false, journeys: false, dustStorm: false, ncm: false, beacons: false, newSensors: false, h2sDrill: false },
  full:  { ai: true, predictive: true,  journeys: true,  dustStorm: true,  ncm: true,  beacons: true,  newSensors: true,  h2sDrill: true },
}

/** URL prefix of each edition (on wm.heatguard.ae the /wm part is hidden by the middleware) */
export const EDITION_BASE: Record<Edition, string> = { scope: '/wm', full: '/wm/full' }

/* ── Optional items (priced separately in the commercial proposal) ── */
export const OPTIONS = {
  twin:    { code: 'O-1', name: 'Plant Digital Twin',   days: 10 },
  ai:      { code: 'O-2', name: 'AI assistant (on site)', days: 7 },
  cctv:    { code: 'O-3', name: 'CCTV connectivity',    days: 5 },
  gates:   { code: 'O-4', name: 'Barrier extension',    days: 3 },
} as const
export type OptionKey = keyof typeof OPTIONS

export const ABU_DHABI_CITY = { lat: 24.4539, lng: 54.3773 }

/* km offset → lat/lng around the site */
const KM_LAT = 1 / 111
const KM_LNG = 1 / (111 * Math.cos((SITE.lat * Math.PI) / 180))
export function offset(eastKm: number, northKm: number) {
  return { lat: SITE.lat + northKm * KM_LAT, lng: SITE.lng + eastKm * KM_LNG }
}
export function kmFromSite(lat: number, lng: number) {
  return { east: (lng - SITE.lng) / KM_LNG, north: (lat - SITE.lat) / KM_LAT }
}

/* ── Weather stations ───────────────────────────────────────────── */

export type SensorKey = 'ta' | 'rh' | 'wind' | 'pressure' | 'solar' | 'globe' | 'visibility' | 'dust'

export const SENSOR_LABEL: Record<SensorKey, string> = {
  ta: 'Air temp', rh: 'Humidity', wind: 'Wind', pressure: 'Pressure',
  solar: 'Solar rad.', globe: 'Black globe', visibility: 'Visibility', dust: 'Dust / PM10',
}

export interface Station {
  id: string
  name: string
  area: 'Main plant' | 'Well pad'
  model: string
  eastKm: number
  northKm: number
  sensors: SensorKey[]
  comms: string
  /** demo: simulated comms state */
  lastSeenMin: number
}

const VAISALA: SensorKey[] = ['ta', 'rh', 'wind', 'pressure']
const MUIR: SensorKey[] = ['ta', 'rh', 'wind', 'pressure']

export const STATIONS: Station[] = [
  { id: 'MP-01', name: 'Inlet / Slug catcher',   area: 'Main plant', model: 'Vaisala', eastKm: -0.6, northKm:  0.45, sensors: VAISALA, comms: 'QML201 logger → dedicated WMS (NM10) → Modbus TCP → DCS (read from Experion)', lastSeenMin: 1 },
  { id: 'MP-02', name: 'Gas treating trains',    area: 'Main plant', model: 'Vaisala', eastKm:  0.5, northKm:  0.4,  sensors: VAISALA, comms: 'QML201 logger → dedicated WMS (NM10) → Modbus TCP → DCS (read from Experion)', lastSeenMin: 1 },
  { id: 'MP-03', name: 'Sulphur recovery',       area: 'Main plant', model: 'Vaisala', eastKm:  0.55, northKm: -0.45, sensors: VAISALA, comms: 'QML201 logger → dedicated WMS (NM10) → Modbus TCP → DCS (read from Experion)', lastSeenMin: 2 },
  { id: 'MP-04', name: 'Utilities / Flare',      area: 'Main plant', model: 'Vaisala', eastKm: -0.55, northKm: -0.5, sensors: VAISALA, comms: 'QML201 logger → dedicated WMS (NM10) → Modbus TCP → DCS (read from Experion)', lastSeenMin: 1 },
  { id: 'WP-01', name: 'Well pad 01',            area: 'Well pad',   model: 'Muir Matheson',   eastKm: -3.5, northKm:  8.0,  sensors: MUIR, comms: 'CR1000 logger → analogue, direct to DCS (read from Experion)', lastSeenMin: 3 },
  { id: 'WP-02', name: 'Well pad 02',            area: 'Well pad',   model: 'Muir Matheson',   eastKm:  1.5, northKm: 10.5,  sensors: MUIR, comms: 'CR1000 logger → analogue, direct to DCS (read from Experion)', lastSeenMin: 2 },
  { id: 'WP-03', name: 'Well pad 03',            area: 'Well pad',   model: 'Muir Matheson',   eastKm:  6.0, northKm:  7.0,  sensors: MUIR, comms: 'CR1000 logger → analogue, direct to DCS (read from Experion)', lastSeenMin: 4 },
  { id: 'WP-04', name: 'Well pad 04',            area: 'Well pad',   model: 'Muir Matheson',   eastKm:  8.5, northKm: -3.0,  sensors: MUIR, comms: 'CR1000 logger → analogue, direct to DCS (read from Experion)', lastSeenMin: 2 },
  { id: 'WP-05', name: 'Well pad 05',            area: 'Well pad',   model: 'Muir Matheson',   eastKm:  4.0, northKm: -9.0,  sensors: MUIR, comms: 'CR1000 logger → analogue, direct to DCS (read from Experion)', lastSeenMin: 3 },
  { id: 'WP-06', name: 'Well pad 06',            area: 'Well pad',   model: 'Muir Matheson',   eastKm: -2.0, northKm: -11.0, sensors: MUIR, comms: 'CR1000 logger → analogue, direct to DCS (read from Experion)', lastSeenMin: 5 },
  { id: 'WP-07', name: 'Well pad 07',            area: 'Well pad',   model: 'Muir Matheson',   eastKm: -8.0, northKm: -5.0,  sensors: MUIR, comms: 'CR1000 logger → analogue, direct to DCS (read from Experion)', lastSeenMin: 47 },
  { id: 'WP-08', name: 'Well pad 08',            area: 'Well pad',   model: 'Muir Matheson',   eastKm: -11.0, northKm:  1.0, sensors: MUIR, comms: 'CR1000 logger → analogue, direct to DCS (read from Experion)', lastSeenMin: 2 },
  { id: 'WP-09', name: 'Well pad 09',            area: 'Well pad',   model: 'Muir Matheson',   eastKm: -8.5, northKm:  6.5,  sensors: MUIR, comms: 'CR1000 logger → analogue, direct to DCS (read from Experion)', lastSeenMin: 3 },
]

export const STALE_AFTER_MIN = 15

/* ── CCTV cameras (stream URLs are filled in from Settings) ─────── */

export interface Camera {
  id: string
  name: string
  route: string
  eastKm: number
  northKm: number
  facing: string
}

export const CAMERAS: Camera[] = [
  { id: 'CAM-01', name: 'Main gate',              route: 'MAR', eastKm:  0.0, northKm:  1.2, facing: 'Gate approach' },
  { id: 'CAM-02', name: 'Access road km 6',       route: 'MAR', eastKm:  0.4, northKm:  6.0, facing: 'Northbound' },
  { id: 'CAM-03', name: 'Camp junction',          route: 'CMP', eastKm:  2.5, northKm:  0.6, facing: 'East to camp' },
  { id: 'CAM-04', name: 'North flowline road',    route: 'WPN', eastKm:  0.8, northKm:  4.5, facing: 'To WP-01/02/03' },
  { id: 'CAM-05', name: 'South flowline road',    route: 'WPS', eastKm:  2.0, northKm: -5.0, facing: 'To WP-04/05/06' },
  { id: 'CAM-06', name: 'West desert track',      route: 'WPW', eastKm: -5.0, northKm:  0.0, facing: 'To WP-07/08/09' },
  { id: 'CAM-07', name: 'Process area',           route: 'PLT', eastKm:  0.2, northKm:  0.1, facing: 'Treating trains' },
  { id: 'CAM-08', name: 'Sulphur yard',           route: 'PLT', eastKm:  0.6, northKm: -0.6, facing: 'Loading area' },
]

/* ── Demo CCTV footage (used until real stream URLs are set in Settings)
   A camera shows a dust/storm clip while its visibility is below the
   GO limit, and the clear-view clip otherwise. All play muted + looped. */

export const CCTV_DUST_CLIPS = [
  'https://www.youtube.com/watch?v=doar3KwwbgQ',
  'https://vimeo.com/3406083',
  'https://www.youtube.com/watch?v=V3dpP5Am3OU',
  // 'https://vimeo.com/10499896' — owner's privacy settings block embedding ("cannot be played here")
]
export const CCTV_CLEAR_CLIPS = [
  // direct MP4s first: they start fastest and have no player controls (540p renditions, ~3-4 MB)
  'https://videos.pond5.com/land-drilling-rig-oman-desert-footage-063170518_main_xxl.mp4',
  'https://videos.pexels.com/video-files/17516669/17516669-sd_960_540_30fps.mp4',
  'https://www.youtube.com/watch?v=zrb8E7tPIR0',
  'https://videos.pexels.com/video-files/26736801/11996989_960_540_30fps.mp4',
]

/** default (demo) clip for a camera, chosen by whether its view is dusty */
export function demoClip(cameraId: string, dusty: boolean): string {
  const n = Number(cameraId.replace(/\D/g, '')) || 1
  const pool = dusty ? CCTV_DUST_CLIPS : CCTV_CLEAR_CLIPS
  return pool[(n - 1) % pool.length]
}

/* ── Road network (km from plant centre; east, north) ───────────────
   Each route = trunk road + spurs to individual pads. Shared by the
   region map and the 3D twin so both show the same roads.          */

export const ROAD_NETWORK: Record<string, [number, number][][]> = {
  MAR: [[[0, 0.68], [0.05, 2.2], [0.1, 3.6], [0.4, 6.0], [0.3, 9.0], [0.55, 11.5], [0.8, 14]]],
  CMP: [[[0.86, 0], [1.8, 0.3], [2.5, 0.6], [3.3, 0.55], [4.0, 0.4]]],
  WPN: [
    [[0.1, 3.6], [0.7, 4.5], [1.05, 5.8], [1.25, 7.6], [1.4, 9.2], [1.5, 10.5]],
    [[1.05, 5.8], [-0.4, 6.3], [-2.0, 7.0], [-3.5, 8.0]],
    [[1.3, 8.0], [2.8, 8.0], [4.4, 7.6], [6.0, 7.0]],
  ],
  WPS: [
    [[0, -0.68], [0.3, -2.2], [1.0, -3.8], [2.0, -5.0], [2.9, -6.6], [3.5, -7.9], [4.0, -9.0]],
    [[2.0, -5.0], [3.8, -4.6], [6.2, -3.7], [8.5, -3.0]],
    [[3.1, -7.0], [1.8, -8.4], [0.0, -9.9], [-2.0, -11.0]],
  ],
  WPW: [
    [[-0.86, 0], [-2.0, 0.15], [-3.5, 0.05], [-5.0, 0.0], [-6.6, 0.35], [-8.2, 0.75], [-11.0, 1.0]],
    [[-5.0, 0.0], [-5.9, -1.6], [-6.9, -3.4], [-8.0, -5.0]],
    [[-7.0, 0.45], [-7.5, 2.3], [-8.0, 4.4], [-8.5, 6.5]],
  ],
}

/** Catmull-Rom smoothing so roads read as curves, not straight spokes */
export function smoothPath(pts: [number, number][], perSeg = 6): [number, number][] {
  if (pts.length < 3) return pts
  const out: [number, number][] = []
  for (let i = 0; i < pts.length - 1; i++) {
    const p0 = pts[Math.max(0, i - 1)], p1 = pts[i], p2 = pts[i + 1], p3 = pts[Math.min(pts.length - 1, i + 2)]
    for (let s = 0; s < perSeg; s++) {
      const t = s / perSeg, t2 = t * t, t3 = t2 * t
      const f = (a: number, b: number, c: number, d: number) =>
        0.5 * (2 * b + (-a + c) * t + (2 * a - 5 * b + 4 * c - d) * t2 + (-a + 3 * b - 3 * c + d) * t3)
      out.push([f(p0[0], p1[0], p2[0], p3[0]), f(p0[1], p1[1], p2[1], p3[1])])
    }
  }
  out.push(pts[pts.length - 1])
  return out
}

/* ── Journey routes ─────────────────────────────────────────────── */

export interface Route {
  id: string
  name: string
  from: string
  to: string
  km: number
  stations: string[]
  cameras: string[]
}

export const ROUTES: Route[] = [
  { id: 'MAR', name: 'Main access road',        from: 'Main gate', to: 'Public highway', km: 14, stations: ['MP-01', 'WP-02'],          cameras: ['CAM-01', 'CAM-02'] },
  { id: 'CMP', name: 'Plant ↔ Accommodation camp', from: 'Main gate', to: 'Camp',      km: 4,  stations: ['MP-02', 'MP-03'],          cameras: ['CAM-03'] },
  { id: 'WPN', name: 'North well pads',         from: 'Plant', to: 'WP-01 · 02 · 03',  km: 11, stations: ['WP-01', 'WP-02', 'WP-03'], cameras: ['CAM-04'] },
  { id: 'WPS', name: 'South well pads',         from: 'Plant', to: 'WP-04 · 05 · 06',  km: 12, stations: ['WP-04', 'WP-05', 'WP-06'], cameras: ['CAM-05'] },
  { id: 'WPW', name: 'West well pads',          from: 'Plant', to: 'WP-07 · 08 · 09',  km: 12, stations: ['WP-07', 'WP-08', 'WP-09'], cameras: ['CAM-06'] },
]

/* ── Muster points (H2S) ────────────────────────────────────────── */

export const MUSTER_POINTS = [
  { id: 'MP-A', name: 'Muster A · North', eastKm:  0.0,  northKm:  0.9 },
  { id: 'MP-B', name: 'Muster B · East',  eastKm:  1.1,  northKm:  0.0 },
  { id: 'MP-C', name: 'Muster C · South', eastKm:  0.0,  northKm: -0.95 },
  { id: 'MP-D', name: 'Muster D · West',  eastKm: -1.1,  northKm:  0.0 },
]

/* ── Thresholds (defaults; editable in Settings) ────────────────── */

export interface Thresholds {
  visGo: number        // m — at/above: GO
  visStop: number      // m — below: STOP (no movement)
  craneGustStop: number
  craneGustCaution: number
  dustCaution: number  // µg/m³
  dustStop: number
}

export const DEFAULT_THRESHOLDS: Thresholds = {
  visGo: 200,
  visStop: 10,
  craneGustStop: 38,
  craneGustCaution: 30,
  dustCaution: 150,
  dustStop: 600,
}

/* ── TWL zones & controls (customer procedures — configurable) ──── */

export type TwlZone = 'unrestricted' | 'acclimatisation' | 'buffer' | 'withdrawal'

export interface ZoneControl {
  label: string
  min: number         // W/m² lower bound (inclusive)
  color: string
  workRest: string
  hydration: string
  controls: string
}

export const DEFAULT_ZONE_CONTROLS: Record<TwlZone, ZoneControl> = {
  unrestricted:    { label: 'Unrestricted',    min: 220, color: '#00D15A', workRest: 'Normal work', hydration: '600 ml / h', controls: 'Standard PPE, routine hydration' },
  acclimatisation: { label: 'Acclimatisation', min: 140, color: '#EAB308', workRest: '45 / 15 min', hydration: '800 ml / h', controls: 'Acclimatised workers only, self-paced work' },
  buffer:          { label: 'Buffer',          min: 115, color: '#F97316', workRest: '30 / 30 min', hydration: '1 L / h',     controls: 'Supervisor permit, buddy system, no lone work' },
  withdrawal:      { label: 'Withdrawal',      min: 0,   color: '#EF4444', workRest: 'Stop routine work', hydration: '1 L / h + electrolytes', controls: 'Essential tasks only under heat-stress permit' },
}

/* ── Integration matrix (D4) ────────────────────────────────────── */

export interface Integration {
  system: string
  product: string
  protocol: string
  direction: string
  data: string
  status: 'Ready' | 'To be confirmed' | 'Planned'
  req: string
}

const ALL_INTEGRATIONS: (Integration & { feature?: keyof Features })[] = [
  { system: 'Main-plant weather stations (4)', product: 'Vaisala, QML201 logger, PKG 2, 3 and 4', protocol: 'Stations → dedicated WMS system (NM10) → Modbus to the DCS; values read from the DCS', direction: 'In',  data: 'Ta, RH, wind speed and direction, pressure', status: 'Ready', req: 'Q1–Q6 · C-1 · C-2' },
  { system: 'Well-pad weather stations (9)', product: 'Muir Matheson, CR1000 logger, PKG 01', protocol: 'Analogue signals, directly to the DCS; values read from the DCS', direction: 'In',  data: 'Ta, RH, wind speed and direction, pressure', status: 'Ready', req: 'Q1–Q6 · C-1 · C-2' },
  { system: 'Plant DCS',                   product: 'Honeywell Experion R530',      protocol: 'Modbus TCP (read; write if approved)', direction: 'In/Out', data: 'In: all 13 station values · Out: TWL zone per station, alarm summary', status: 'To be confirmed', req: 'Q7, Q8' },
  { system: 'Data history',                product: 'On-site time-series store (no plant historian)', protocol: 'Internal to the Heatguard platform', direction: 'In/Out', data: 'All readings, TWL, alarms and actions', status: 'Planned', req: 'Q9, Q10' },
  { system: 'PAGA',                        product: 'Tyco ACE 100',                 protocol: 'External trigger: dry contacts or network interface (TBC)', direction: 'Out', data: 'Pre-recorded messages by zone; approval or automatic per C&E', status: 'To be confirmed', req: 'Q11, Q12' },
  { system: 'Access control',              product: 'Honeywell EBI R600',           protocol: 'BACnet or Modbus over Ethernet/IP', direction: 'Out', data: 'Red Zone boom barrier (Security Gates 1, 2 and Sulphur gate: option O-4); approval or automatic per C&E', status: 'Ready', req: 'Q13, Q14' },
  { system: 'TWL field beacons',           product: 'Zone 1 Ex LED beacons (new)', protocol: 'DCS digital outputs or new Ex remote I/O', direction: 'Out', data: 'TWL zone colour per station', status: 'Planned', req: 'Additional', feature: 'beacons' },
  { system: 'Black-globe sensors',         product: 'Zone 1 globe sensors (new)', protocol: 'Station logger or DCS analogue input', direction: 'In', data: 'Measured globe temperature for TWL', status: 'Planned', req: 'Additional', feature: 'newSensors' },
  { system: 'Visibility sensors',          product: 'Forward-scatter, Zone 1 (new)', protocol: 'Modbus / analogue to the DCS', direction: 'In',  data: 'Visibility (m), fog flag', status: 'Planned', req: 'Additional', feature: 'newSensors' },
  { system: 'NCM weather warnings',        product: 'National Center of Meteorology', protocol: 'ADNOC-accepted transfer method, or operator entry', direction: 'In', data: 'Heavy-rain and high-wind warnings', status: 'To be confirmed', req: 'Additional', feature: 'ncm' },
  { system: 'CCTV (option O-3)',           product: 'Honeywell DVM (≈700 outdoor cameras; selected cameras shown)', protocol: 'View-only: DVM SDK or stream export (TBC)', direction: 'In',  data: 'Live video of selected cameras', status: 'To be confirmed', req: 'Q22' },
]

export function integrationsFor(f: Features): Integration[] {
  return ALL_INTEGRATIONS.filter(i => !i.feature || f[i.feature])
}

/* ── Cause & effect ───────────────────────────────────────
   Every action defaults to operator approval. A row can be switched to
   automatic only once the HSE-approved C&E reference is entered in
   Settings. Beacons are indication only and always follow the zone. */

export interface CauseEffect {
  id: string
  cause: string
  /** alert ids: entries ending in "-" match as prefixes, others exactly */
  keys: string[]
  paga?: string
  access?: string
  beacon?: string
}

const ALL_CAUSE_EFFECT: (CauseEffect & { feature?: keyof Features })[] = [
  { id: 'CE-01', cause: 'TWL in Withdrawal zone at a station', keys: ['twl-w-'], paga: 'Withdrawal message to the station zone', access: 'Restrict entry to heat-stress permit holders', beacon: 'Red, flashing' },
  { id: 'CE-02', cause: 'TWL in Buffer zone at a station',     keys: ['twl-b-'], paga: 'Buffer advisory to the station zone', beacon: 'Orange' },
  { id: 'CE-03', cause: 'Route visibility below the STOP limit', keys: ['vis-s-'], paga: 'Drivers: all vehicle movement suspended', access: 'Hold the vehicle exit barrier', feature: 'journeys' },
  { id: 'CE-04', cause: 'Route visibility below the GO limit',   keys: ['vis-c-'], paga: 'Drivers: convoy, headlights, max 20 km/h', feature: 'journeys' },
  { id: 'CE-05', cause: 'Gusts at or above the crane stop limit', keys: ['wind-crane'], paga: 'Lifting crews: suspend all lifts' },
  { id: 'CE-06', cause: 'Airborne dust above the high limit',     keys: ['dust-high'], paga: 'Dust masks and goggles outdoors', feature: 'dustStorm' },
  { id: 'CE-07', cause: 'Dust storm forecast to reach the plant', keys: ['storm-eta'], paga: 'Storm warning: secure materials', feature: 'dustStorm' },
  { id: 'CE-08', cause: 'NCM heavy-rain or high-wind warning',    keys: ['ncm-'], paga: 'NCM warning message', feature: 'ncm' },
]

export function causeEffectRows(f: Features): CauseEffect[] {
  return ALL_CAUSE_EFFECT
    .filter(ce => !ce.feature || f[ce.feature])
    .map(ce => (f.beacons ? ce : { ...ce, beacon: undefined }))
}

export function causeEffectFor(alertId: string): CauseEffect | undefined {
  return ALL_CAUSE_EFFECT.find(ce => ce.keys.some(k => (k.endsWith('-') ? alertId.startsWith(k) : alertId === k)))
}

/* ── TWL field beacons (one per station) ────────────────────────── */

export function beaconDrive(area: Station['area']): string {
  return area === 'Main plant' ? 'DCS digital output or Ex remote I/O' : 'DCS digital output at the well pad (TBC)'
}

/** browser path → the matching in-app path of the scope edition
    ('/', '/full', '/wm/full' → '/wm'; '/full/alerts', '/wm/full/alerts' → '/wm/alerts') */
export function scopePath(pathname: string): string {
  const clean = pathname.replace(/\/$/, '') || '/'
  const p = clean === '/' ? '/wm' : clean.startsWith('/wm') ? clean : `/wm${clean}`
  if (p === '/wm/full') return '/wm'
  if (p.startsWith('/wm/full/')) return `/wm${p.slice(8)}`
  return p
}
