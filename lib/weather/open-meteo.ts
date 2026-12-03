/* ──────────────────────────────────────────────────────────────────
   Open-Meteo client (weather forecast + CAMS air quality).
   No API key needed. All times are returned in site-local time
   (Asia/Dubai) as "YYYY-MM-DDTHH:mm" strings.
   Note: the free Open-Meteo tier is for non-commercial use — a paid
   API plan is required for commercial production traffic.
────────────────────────────────────────────────────────────────── */

const TZ = 'Asia%2FDubai'
const WX_URL = 'https://api.open-meteo.com/v1/forecast'
const AQ_URL = 'https://air-quality-api.open-meteo.com/v1/air-quality'

const WX_VARS = [
  'temperature_2m', 'relative_humidity_2m', 'apparent_temperature',
  'wind_speed_10m', 'wind_gusts_10m', 'wind_direction_10m',
  'visibility', 'uv_index', 'precipitation', 'weather_code',
].join(',')
const AQ_VARS = 'pm10,pm2_5,dust,us_aqi'

/** Forecast horizon shared by the map slider and the AI assistant (CAMS dust goes ~5 days out). */
export const FORECAST_HOURS = 96

export interface WeatherPoint {
  time:        string        // site-local "YYYY-MM-DDTHH:mm"
  tempC:       number
  humidity:    number        // %
  apparentC:   number
  windKmh:     number
  gustKmh:     number
  windDir:     number        // degrees, direction the wind blows FROM
  visibilityM: number | null
  uv:          number
  precipMm:    number
  weatherCode: number        // WMO code
  pm10:        number | null // µg/m³
  pm25:        number | null
  dust:        number | null
  usAqi:       number | null
  wbgt:        number        // estimated, °C
}

export interface SiteWeather {
  current:   WeatherPoint
  hourly:    WeatherPoint[]  // next 24 hours, starting with the current hour
  fetchedAt: number
}

/* ── WBGT estimate ───────────────────────────────────────────────
   Australian Bureau of Meteorology approximation for WBGT in shade:
   WBGT ≈ 0.567·T + 0.393·e + 3.94, e = vapour pressure (hPa).
   Direct sun typically adds 2–3 °C, so treat this as a lower bound. */
export function estimateWbgt(tempC: number, humidity: number): number {
  const e = (humidity / 100) * 6.105 * Math.exp((17.27 * tempC) / (237.7 + tempC))
  return Math.round((0.567 * tempC + 0.393 * e + 3.94) * 10) / 10
}

type Series = Record<string, Array<number | null> | string[]>

function num(series: Series | undefined, key: string, i: number): number | null {
  const v = series?.[key]?.[i]
  return typeof v === 'number' ? v : null
}

type Get = (key: string) => number | null

function toPoint(time: string, wx: Get, aq: Get): WeatherPoint {
  const tempC    = wx('temperature_2m') ?? 0
  const humidity = wx('relative_humidity_2m') ?? 0
  return {
    time,
    tempC,
    humidity,
    apparentC:   wx('apparent_temperature') ?? tempC,
    windKmh:     wx('wind_speed_10m') ?? 0,
    gustKmh:     wx('wind_gusts_10m') ?? 0,
    windDir:     wx('wind_direction_10m') ?? 0,
    visibilityM: wx('visibility'),
    uv:          wx('uv_index') ?? 0,
    precipMm:    wx('precipitation') ?? 0,
    weatherCode: wx('weather_code') ?? 0,
    pm10:        aq('pm10'),
    pm25:        aq('pm2_5'),
    dust:        aq('dust'),
    usAqi:       aq('us_aqi'),
    wbgt:        estimateWbgt(tempC, humidity),
  }
}

const none: Get = () => null
const scalar = (o: Record<string, unknown> | undefined): Get =>
  o ? key => (typeof o[key] === 'number' ? (o[key] as number) : null) : none
const at = (s: Series | undefined, i: number): Get =>
  s && i >= 0 ? key => num(s, key, i) : none

async function getJson<T>(url: string): Promise<T> {
  const res = await fetch(url)
  if (!res.ok) throw new Error(`Open-Meteo request failed (${res.status})`)
  return res.json() as Promise<T>
}

interface SingleResponse {
  current?: Record<string, number | string>
  hourly?:  Series & { time: string[] }
}

/** Current conditions + next `hours` hourly forecast for one location. */
export async function fetchSiteWeather(lat: number, lng: number, hours = 24): Promise<SiteWeather> {
  const loc = `latitude=${lat}&longitude=${lng}&timezone=${TZ}&forecast_hours=${hours}`
  const [wx, aq] = await Promise.all([
    getJson<SingleResponse>(`${WX_URL}?${loc}&current=${WX_VARS}&hourly=${WX_VARS}`),
    // Air quality is a nice-to-have: don't fail the whole card if it's down
    getJson<SingleResponse>(`${AQ_URL}?${loc}&current=${AQ_VARS}&hourly=${AQ_VARS}`).catch(() => null),
  ])

  if (!wx.current || !wx.hourly) throw new Error('Open-Meteo returned no data')

  const current = toPoint(String(wx.current.time), scalar(wx.current), scalar(aq?.current))

  const aqIndex = new Map((aq?.hourly?.time ?? []).map((t, idx) => [t, idx]))
  const hourly = wx.hourly.time.map((t, i) =>
    toPoint(t, at(wx.hourly, i), at(aq?.hourly, aqIndex.get(t) ?? -1)),
  )

  return { current, hourly, fetchedAt: Date.now() }
}

/* ── Regional grid (map layers) ─────────────────────────────────── */

export interface GridHour {
  pm10:        number | null
  dust:        number | null
  windKmh:     number | null
  gustKmh:     number | null
  windDir:     number | null
  visibilityM: number | null
}

export interface GridCell {
  lat:   number
  lng:   number
  hours: GridHour[]   // aligned with WeatherGrid.times
}

export interface WeatherGrid {
  times: string[]
  step:  number       // cell size in degrees
  cells: GridCell[]
}

/** size × size grid of points centred on (lat, lng), `step` degrees apart. */
export async function fetchWeatherGrid(
  lat: number,
  lng: number,
  { size = 7, step = 0.15, hours = FORECAST_HOURS } = {},
): Promise<WeatherGrid> {
  const half = (size - 1) / 2
  const pts: Array<{ lat: number; lng: number }> = []
  for (let r = 0; r < size; r++) {
    for (let c = 0; c < size; c++) {
      pts.push({
        lat: Math.round((lat + (r - half) * step) * 1e4) / 1e4,
        lng: Math.round((lng + (c - half) * step) * 1e4) / 1e4,
      })
    }
  }
  const loc =
    `latitude=${pts.map(p => p.lat).join(',')}` +
    `&longitude=${pts.map(p => p.lng).join(',')}` +
    `&timezone=${TZ}&forecast_hours=${hours}`

  type Multi = Array<{ hourly: Series & { time: string[] } }>
  const [wx, aq] = await Promise.all([
    getJson<Multi>(`${WX_URL}?${loc}&hourly=wind_speed_10m,wind_gusts_10m,wind_direction_10m,visibility`),
    getJson<Multi>(`${AQ_URL}?${loc}&hourly=pm10,dust`).catch(() => null),
  ])

  const times = wx[0]?.hourly.time ?? []
  const cells: GridCell[] = pts.map((p, k) => {
    const w = wx[k]?.hourly
    const a = aq?.[k]?.hourly
    const aIdx = new Map((a?.time ?? []).map((t, idx) => [t, idx]))
    return {
      ...p,
      hours: times.map((t, i) => {
        const j = aIdx.get(t) ?? -1
        return {
          pm10:        j >= 0 ? num(a, 'pm10', j) : null,
          dust:        j >= 0 ? num(a, 'dust', j) : null,
          windKmh:     num(w, 'wind_speed_10m', i),
          gustKmh:     num(w, 'wind_gusts_10m', i),
          windDir:     num(w, 'wind_direction_10m', i),
          visibilityM: num(w, 'visibility', i),
        }
      }),
    }
  })

  return { times, step, cells }
}

/* ── Small cache so several widgets share one request ───────────── */

const CACHE_TTL = 15 * 60 * 1000
const cache = new Map<string, { at: number; promise: Promise<unknown> }>()

export function cached<T>(key: string, load: () => Promise<T>): Promise<T> {
  const hit = cache.get(key)
  if (hit && Date.now() - hit.at < CACHE_TTL) return hit.promise as Promise<T>
  const promise = load().catch(err => {
    cache.delete(key)
    throw err
  })
  cache.set(key, { at: Date.now(), promise })
  return promise
}

/* ── Formatting helpers (work on site-local time strings) ───────── */

export function hourLabel(time: string): string {
  return time.slice(11, 16)
}

export function dayHourLabel(time: string): string {
  const [y, m, d] = time.slice(0, 10).split('-').map(Number)
  const day = new Date(Date.UTC(y, m - 1, d)).toLocaleDateString('en-US', { weekday: 'short', timeZone: 'UTC' })
  return `${day} ${hourLabel(time)}`
}

/** Compass label for a direction in degrees (e.g. 184 → "S"). */
export function compass(deg: number): string {
  const dirs = ['N', 'NE', 'E', 'SE', 'S', 'SW', 'W', 'NW']
  return dirs[Math.round((((deg % 360) + 360) % 360) / 45) % 8]
}
