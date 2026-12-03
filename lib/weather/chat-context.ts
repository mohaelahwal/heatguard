/* Live site weather, formatted for the HeatGuard AI system prompt. */
import { fetchSiteWeather, compass, FORECAST_HOURS, type WeatherPoint } from './open-meteo'
import { assessActivities } from './assess'
import { SITES, DEFAULT_SITE_ID } from './sites'

const WEATHER_FORECAST_HOURS = FORECAST_HOURS

function dateLabel(time: string): string {
  const [y, m, d] = time.slice(0, 10).split('-').map(Number)
  const date = new Date(Date.UTC(y, m - 1, d))
  const wd  = date.toLocaleDateString('en-GB', { weekday: 'short', timeZone: 'UTC' })
  const mon = date.toLocaleDateString('en-GB', { month: 'short', timeZone: 'UTC' })
  return `${wd} ${d} ${mon} ${time.slice(11, 16)}`
}

function aqiBand(v: number | null): string {
  if (v == null) return 'n/a'
  if (v > 200) return 'very unhealthy'
  if (v > 150) return 'unhealthy'
  if (v > 100) return 'unhealthy for sensitive groups'
  if (v > 50)  return 'moderate'
  return 'good'
}

/* Each status sits right next to the measurement that drives it, so the
   model can't attach a wind restriction to the dust reading (or vice versa). */
function row(p: WeatherPoint): string {
  const a = Object.fromEntries(assessActivities(p).map(x => [x.key, x]))
  const s = (key: string, name: string) =>
    a[key].status === 'go' ? `${name} OK` : `${name} ${a[key].status.toUpperCase()}: ${a[key].reason}`

  const windTags = [s('crane', 'crane'), s('height', 'height work')]
  const vis = p.visibilityM == null ? 'n/a' : `${(p.visibilityM / 1000).toFixed(1)} km`
  return [
    `${dateLabel(p.time)} (${p.time})`,
    `temp ${Math.round(p.tempC)}°C, RH ${Math.round(p.humidity)}%, WBGT ${p.wbgt} (${s('outdoor', 'heavy outdoor work')})`,
    `wind ${Math.round(p.windKmh)} km/h from ${compass(p.windDir)}, gusts ${Math.round(p.gustKmh)} km/h (${windTags.join('; ')})`,
    `visibility ${vis} (${s('vehicles', 'vehicles & plant')})`,
    `PM10 ${p.pm10 == null ? 'n/a' : Math.round(p.pm10)} µg/m³ (${s('respiratory', 'dust exposure')}), dust ${p.dust == null ? 'n/a' : Math.round(p.dust)} µg/m³, AQI ${p.usAqi ?? 'n/a'} (${aqiBand(p.usAqi)})`,
  ].join(' | ')
}

export async function buildWeatherContext(siteId = DEFAULT_SITE_ID): Promise<string> {
  const site = SITES[siteId] ?? SITES[DEFAULT_SITE_ID]
  try {
    const w = await fetchSiteWeather(site.lat, site.lng, WEATHER_FORECAST_HOURS)
    const c = w.current
    const now = assessActivities(c)
      .map(a => `- ${a.label}: ${a.status.toUpperCase()} (${a.reason})`)
      .join('\n')
    return `
SITE WEATHER — LIVE (${site.name}, site id "${site.id}", Open-Meteo + CAMS modelled data, not on-site sensors):
Current site time: ${dateLabel(c.time)} (Asia/Dubai)
Now: ${row(c)}
Activity status now:
${now}

HOURLY FORECAST — next ${WEATHER_FORECAST_HOURS} h (site-local time, ISO time in brackets):
${w.hourly.map(row).join('\n')}
`.trim()
  } catch {
    return 'SITE WEATHER — LIVE: currently unavailable (weather service did not respond).'
  }
}
