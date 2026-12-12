/* Live base weather for the plant site (Open-Meteo forecast + CAMS dust). */
import { cached } from '@/lib/weather/open-meteo'
import { SITE } from './config'

export interface BaseHour {
  time:     string   // site-local "YYYY-MM-DDTHH:mm"
  ta:       number
  rh:       number
  windKmh:  number
  gustKmh:  number
  windDir:  number
  pressure: number
  solar:    number   // W/m²
  visM:     number | null
  code:     number
  dust:     number | null
  pm10:     number | null
}

const TZ = 'Asia%2FDubai'
const WX = 'temperature_2m,relative_humidity_2m,wind_speed_10m,wind_gusts_10m,wind_direction_10m,surface_pressure,shortwave_radiation,visibility,weather_code'

type Series = Record<string, Array<number | null>> & { time: string[] }

async function getJson<T>(url: string): Promise<T> {
  const res = await fetch(url)
  if (!res.ok) throw new Error(`Weather service error (${res.status})`)
  return res.json() as Promise<T>
}

function merge(wx: Series, aq: Series | null): BaseHour[] {
  const aqIdx = new Map((aq?.time ?? []).map((t, i) => [t, i]))
  const n = (s: Series | null | undefined, k: string, i: number) => {
    const v = s?.[k]?.[i]
    return typeof v === 'number' ? v : null
  }
  return wx.time.map((time, i) => {
    const j = aqIdx.get(time) ?? -1
    return {
      time,
      ta:       n(wx, 'temperature_2m', i) ?? 30,
      rh:       n(wx, 'relative_humidity_2m', i) ?? 30,
      windKmh:  n(wx, 'wind_speed_10m', i) ?? 10,
      gustKmh:  n(wx, 'wind_gusts_10m', i) ?? 15,
      windDir:  n(wx, 'wind_direction_10m', i) ?? 315,
      pressure: n(wx, 'surface_pressure', i) ?? 1005,
      solar:    n(wx, 'shortwave_radiation', i) ?? 0,
      visM:     n(wx, 'visibility', i),
      code:     n(wx, 'weather_code', i) ?? 0,
      dust:     j >= 0 ? n(aq, 'dust', j) : null,
      pm10:     j >= 0 ? n(aq, 'pm10', j) : null,
    }
  })
}

/** `hours` hours starting at 00:00 today (site time), so "Today" is a full calendar day. */
export function fetchBaseForecast(hours = 168): Promise<BaseHour[]> {
  return cached(`wm:base:day0:${hours}`, async () => {
    const loc = `latitude=${SITE.lat}&longitude=${SITE.lng}&timezone=${TZ}&forecast_days=${Math.ceil(hours / 24)}`
    const [wx, aq] = await Promise.all([
      getJson<{ hourly: Series }>(`https://api.open-meteo.com/v1/forecast?${loc}&hourly=${WX}`),
      getJson<{ hourly: Series }>(`https://air-quality-api.open-meteo.com/v1/air-quality?${loc}&hourly=dust,pm10`).catch(() => null),
    ])
    return merge(wx.hourly, aq?.hourly ?? null).slice(0, hours)
  })
}

/** index of the current site-local hour within a base series starting at 00:00 today */
export function nowIndex(base: BaseHour[] | null): number {
  if (!base?.length) return 0
  const nowKey = new Date().toLocaleString('sv-SE', { timeZone: 'Asia/Dubai' }).slice(0, 13).replace(' ', 'T')
  const i = base.findIndex(h => h.time.slice(0, 13) === nowKey)
  return i >= 0 ? i : 0
}

/** Last `days` days (model analysis) — stands in for site history until the on-site store fills. */
export function fetchHistory(days = 7): Promise<BaseHour[]> {
  return cached(`wm:hist:${days}`, async () => {
    const loc = `latitude=${SITE.lat}&longitude=${SITE.lng}&timezone=${TZ}&past_days=${days}&forecast_days=1`
    const [wx, aq] = await Promise.all([
      getJson<{ hourly: Series }>(`https://api.open-meteo.com/v1/forecast?${loc}&hourly=${WX}`),
      getJson<{ hourly: Series }>(`https://air-quality-api.open-meteo.com/v1/air-quality?${loc}&hourly=dust,pm10`).catch(() => null),
    ])
    const all = merge(wx.hourly, aq?.hourly ?? null)
    const nowKey = new Date().toLocaleString('sv-SE', { timeZone: 'Asia/Dubai' }).slice(0, 13).replace(' ', 'T')
    return all.filter(h => h.time.slice(0, 13) <= nowKey)
  })
}

/** Offline fallback so the demo still renders if the weather service is unreachable. */
export function syntheticBase(hours = 72): BaseHour[] {
  const now = new Date()
  const local = new Date(now.toLocaleString('en-US', { timeZone: 'Asia/Dubai' }))
  local.setHours(0, 0, 0, 0)
  return Array.from({ length: hours }, (_, i) => {
    const d = new Date(local.getTime() + i * 3600e3)
    const hr = d.getHours()
    const day = Math.max(0, Math.sin(((hr - 6) / 12) * Math.PI))
    const pad = (x: number) => String(x).padStart(2, '0')
    return {
      time: `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(hr)}:00`,
      ta: 24 + 10 * day, rh: 55 - 30 * day, windKmh: 12 + 6 * day, gustKmh: 20 + 8 * day, windDir: 320,
      pressure: 1012, solar: 850 * day, visM: 20000, code: 0, dust: 80, pm10: 70,
    }
  })
}

/** "Summer heatwave" scenario — typical July conditions inland Al Dhafra
 *  (night ~33 °C, afternoon ~47 °C, dew point ~18 °C, strong sun). */
export function heatwaveBase(hours = 72): BaseHour[] {
  const now = new Date(new Date().toLocaleString('en-US', { timeZone: 'Asia/Dubai' }))
  now.setHours(0, 0, 0, 0)
  const pad = (x: number) => String(x).padStart(2, '0')
  return Array.from({ length: hours }, (_, i) => {
    const d = new Date(now.getTime() + i * 3600e3)
    const hr = d.getHours()
    const sun = Math.max(0, Math.sin(((hr - 5.5) / 13.5) * Math.PI))
    const warm = Math.max(0, Math.sin(((hr - 7) / 16) * Math.PI))
    const day = Math.floor(i / 24)
    const ta = 33 + 14 * warm + day * 0.6
    const dew = 18 - 6 * warm
    const rh = Math.round(100 * Math.exp((17.27 * dew) / (dew + 237.3) - (17.27 * ta) / (ta + 237.3)))
    return {
      time: `2026-07-${pad(14 + day)}T${pad(hr)}:00`,
      ta: Math.round(ta * 10) / 10, rh, windKmh: 8 + 4 * sun, gustKmh: 14 + 8 * sun, windDir: 300 + 30 * sun,
      pressure: 998, solar: Math.round(1010 * sun), visM: 15000, code: 0, dust: 110 + 90 * sun, pm10: 120,
    }
  })
}
