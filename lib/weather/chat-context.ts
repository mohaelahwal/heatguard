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

const SHORT: Record<string, string> = {
  crane: 'crane', height: 'height work', vehicles: 'vehicles', outdoor: 'outdoor work', respiratory: 'dust',
}

function row(p: WeatherPoint): string {
  const vis = p.visibilityM == null ? 'n/a' : `${(p.visibilityM / 1000).toFixed(1)} km`
  const restricted = assessActivities(p)
    .filter(a => a.status !== 'go')
    .map(a => `${SHORT[a.key]} ${a.status.toUpperCase()}`)
  return [
    `${dateLabel(p.time)} (${p.time})`,
    `${Math.round(p.tempC)}°C RH${Math.round(p.humidity)}% WBGT ${p.wbgt}`,
    `wind ${Math.round(p.windKmh)} km/h from ${compass(p.windDir)}, gusts ${Math.round(p.gustKmh)}`,
    `vis ${vis}`,
    `PM10 ${p.pm10 == null ? 'n/a' : Math.round(p.pm10)} dust ${p.dust == null ? 'n/a' : Math.round(p.dust)} AQI ${p.usAqi ?? 'n/a'}`,
    restricted.length ? restricted.join(', ') : 'all GO',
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
