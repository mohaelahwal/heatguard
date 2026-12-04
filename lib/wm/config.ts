/* ──────────────────────────────────────────────────────────────────
   Heatguard Weather Monitoring — site configuration (demo)
   Desert gas plant, Al Dhafra Region, Abu Dhabi.
   Station / interface details mirror the preliminary briefing and are
   NOT physically verified — everything marked "to be confirmed".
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

const MAWS: SensorKey[] = ['ta', 'rh', 'wind', 'pressure', 'solar']
const MUIR: SensorKey[] = ['ta', 'rh', 'wind']

export const STATIONS: Station[] = [
  { id: 'MP-01', name: 'Inlet / Slug catcher',   area: 'Main plant', model: 'Vaisala MAWS301', eastKm: -0.6, northKm:  0.45, sensors: MAWS, comms: 'Plant fibre → NM10 (ERT)', lastSeenMin: 1 },
  { id: 'MP-02', name: 'Gas treating trains',    area: 'Main plant', model: 'Vaisala MAWS301', eastKm:  0.5, northKm:  0.4,  sensors: MAWS, comms: 'Plant fibre → NM10 (ERT)', lastSeenMin: 1 },
  { id: 'MP-03', name: 'Sulphur recovery',       area: 'Main plant', model: 'Vaisala MAWS301', eastKm:  0.55, northKm: -0.45, sensors: MAWS, comms: 'Plant fibre → NM10 (ERT)', lastSeenMin: 2 },
  { id: 'MP-04', name: 'Utilities / Flare',      area: 'Main plant', model: 'Vaisala MAWS301', eastKm: -0.55, northKm: -0.5, sensors: MAWS, comms: 'Plant fibre → NM10 (ERT)', lastSeenMin: 1 },
  { id: 'WP-01', name: 'Well pad 01',            area: 'Well pad',   model: 'Muir Matheson',   eastKm: -3.5, northKm:  8.0,  sensors: MUIR, comms: 'Well-pad link (TBC)', lastSeenMin: 3 },
  { id: 'WP-02', name: 'Well pad 02',            area: 'Well pad',   model: 'Muir Matheson',   eastKm:  1.5, northKm: 10.5,  sensors: MUIR, comms: 'Well-pad link (TBC)', lastSeenMin: 2 },
  { id: 'WP-03', name: 'Well pad 03',            area: 'Well pad',   model: 'Muir Matheson',   eastKm:  6.0, northKm:  7.0,  sensors: MUIR, comms: 'Well-pad link (TBC)', lastSeenMin: 4 },
  { id: 'WP-04', name: 'Well pad 04',            area: 'Well pad',   model: 'Muir Matheson',   eastKm:  8.5, northKm: -3.0,  sensors: MUIR, comms: 'Well-pad link (TBC)', lastSeenMin: 2 },
  { id: 'WP-05', name: 'Well pad 05',            area: 'Well pad',   model: 'Muir Matheson',   eastKm:  4.0, northKm: -9.0,  sensors: MUIR, comms: 'Well-pad link (TBC)', lastSeenMin: 3 },
  { id: 'WP-06', name: 'Well pad 06',            area: 'Well pad',   model: 'Muir Matheson',   eastKm: -2.0, northKm: -11.0, sensors: MUIR, comms: 'Well-pad link (TBC)', lastSeenMin: 5 },
  { id: 'WP-07', name: 'Well pad 07',            area: 'Well pad',   model: 'Muir Matheson',   eastKm: -8.0, northKm: -5.0,  sensors: MUIR, comms: 'Well-pad link (TBC)', lastSeenMin: 47 },
  { id: 'WP-08', name: 'Well pad 08',            area: 'Well pad',   model: 'Muir Matheson',   eastKm: -11.0, northKm:  1.0, sensors: MUIR, comms: 'Well-pad link (TBC)', lastSeenMin: 2 },
  { id: 'WP-09', name: 'Well pad 09',            area: 'Well pad',   model: 'Muir Matheson',   eastKm: -8.5, northKm:  6.5,  sensors: MUIR, comms: 'Well-pad link (TBC)', lastSeenMin: 3 },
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
  status: 'Simulated' | 'To be confirmed' | 'Planned'
  req: string
}

export const INTEGRATIONS: Integration[] = [
  { system: 'Main-plant weather stations', product: '4 × Vaisala MAWS301 via NM10', protocol: 'Modbus TCP / NM10 export (TBC)', direction: 'In',  data: 'Ta, RH, wind, pressure, solar', status: 'Simulated', req: 'R1' },
  { system: 'Well-pad weather stations',   product: '9 × Muir Matheson',            protocol: 'Modbus / serial gateway (TBC)', direction: 'In',  data: 'Ta, RH, wind',                  status: 'Simulated', req: 'R1' },
  { system: 'Plant DCS',                   product: 'Honeywell Experion R530',      protocol: 'Modbus TCP (OPC UA if approved)', direction: 'Out', data: 'TWL zone, alerts, visibility status', status: 'To be confirmed', req: 'R6' },
  { system: 'Historian',                   product: 'Honeywell PHD',                protocol: 'PHD read API / OPC HDA (TBC)', direction: 'In/Out', data: 'Historical weather, TWL history', status: 'To be confirmed', req: 'R3 · R6' },
  { system: 'PAGA',                        product: 'Spectrum Lumnex ACE 100',      protocol: 'Relay / dry-contact I/O',      direction: 'Out', data: 'Pre-recorded EN/AR messages by zone', status: 'Simulated', req: 'R4' },
  { system: 'Access control',              product: 'Honeywell EBI R600',           protocol: 'BACnet/IP or Modbus (TBC)',    direction: 'Out', data: 'Zone restriction requests (human-approved)', status: 'Simulated', req: 'R5' },
  { system: 'CCTV',                        product: 'Road / field cameras',         protocol: 'RTSP → HLS gateway',           direction: 'In',  data: 'Live video, visibility check', status: 'Planned', req: '§4' },
  { system: 'Visibility / fog sensors',    product: 'Forward-scatter or LiDAR (new)', protocol: 'Modbus / serial',            direction: 'In',  data: 'Visibility (m), fog flag', status: 'Planned', req: 'R1 · §4' },
]
