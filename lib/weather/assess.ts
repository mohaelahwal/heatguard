/* ──────────────────────────────────────────────────────────────────
   Turns weather readings into GO / CAUTION / STOP decisions per
   site activity. All limits live in THRESHOLDS — adjust them to the
   client's HSE plan / crane manufacturer limits.
────────────────────────────────────────────────────────────────── */
import type { WeatherPoint } from './open-meteo'
import { hourLabel } from './open-meteo'

export type Status = 'go' | 'caution' | 'stop'

export const THRESHOLDS = {
  crane:      { gustCaution: 30, gustStop: 38 },          // km/h — lifting operations
  height:     { gustCaution: 35, gustStop: 45, windStop: 38 }, // km/h — work at height
  visibility: { caution: 3000, stop: 1000 },              // metres — vehicle & plant movement
  pm10:       { caution: 100, stop: 250 },                // µg/m³ — respiratory protection
  wbgt:       { caution: 30, stop: 35 },                  // °C — heavy outdoor work
  uvCaution:  8,
  rainCaution: 0.5,                                       // mm/h — wet surfaces
} as const

/** UAE midday work ban: 15 June – 15 September, 12:30–15:00. */
export function inMiddayBan(time: string): boolean {
  const month = Number(time.slice(5, 7))
  const day   = Number(time.slice(8, 10))
  const mins  = Number(time.slice(11, 13)) * 60 + Number(time.slice(14, 16))
  const inSeason = (month === 6 && day >= 15) || month === 7 || month === 8 || (month === 9 && day <= 15)
  // hourly slots: treat the 12:00 slot as affected (ban starts 12:30)
  return inSeason && mins >= 12 * 60 && mins < 15 * 60
}

export const isThunderstorm = (code: number) => code >= 95

export type ActivityKey = 'crane' | 'height' | 'vehicles' | 'outdoor' | 'respiratory'

export interface ActivityAssessment {
  key:    ActivityKey
  label:  string
  status: Status
  reason: string
}

const RANK: Record<Status, number> = { go: 0, caution: 1, stop: 2 }

export function worst(statuses: Status[]): Status {
  return statuses.reduce<Status>((a, b) => (RANK[b] > RANK[a] ? b : a), 'go')
}

function workRest(wbgt: number): string {
  if (wbgt >= 32) return 'Work/rest 30/30 min'
  return 'Work/rest 45/15 min'
}

export function assessActivities(p: WeatherPoint): ActivityAssessment[] {
  const T = THRESHOLDS
  const storm = isThunderstorm(p.weatherCode)
  const gust = Math.round(p.gustKmh)

  const crane: ActivityAssessment = storm
    ? { key: 'crane', label: 'Crane & lifting', status: 'stop', reason: 'Thunderstorm — lightning risk' }
    : gust >= T.crane.gustStop
      ? { key: 'crane', label: 'Crane & lifting', status: 'stop', reason: `Gusts ${gust} km/h ≥ ${T.crane.gustStop} limit` }
      : gust >= T.crane.gustCaution
        ? { key: 'crane', label: 'Crane & lifting', status: 'caution', reason: `Gusts ${gust} km/h — monitor loads` }
        : { key: 'crane', label: 'Crane & lifting', status: 'go', reason: `Gusts ${gust} km/h` }

  const height: ActivityAssessment = storm
    ? { key: 'height', label: 'Work at height', status: 'stop', reason: 'Thunderstorm — come down' }
    : gust >= T.height.gustStop || p.windKmh >= T.height.windStop
      ? { key: 'height', label: 'Work at height', status: 'stop', reason: `Wind ${Math.round(p.windKmh)} / gusts ${gust} km/h` }
      : gust >= T.height.gustCaution
        ? { key: 'height', label: 'Work at height', status: 'caution', reason: `Gusts ${gust} km/h — secure tools` }
        : p.precipMm >= T.rainCaution
          ? { key: 'height', label: 'Work at height', status: 'caution', reason: 'Rain — slippery surfaces' }
          : { key: 'height', label: 'Work at height', status: 'go', reason: `Wind ${Math.round(p.windKmh)} km/h` }

  const vis = p.visibilityM
  const visKm = vis == null ? null : Math.round(vis / 100) / 10
  const vehicles: ActivityAssessment =
    vis == null
      ? { key: 'vehicles', label: 'Vehicles & plant', status: 'go', reason: 'Visibility n/a' }
      : vis < T.visibility.stop
        ? { key: 'vehicles', label: 'Vehicles & plant', status: 'stop', reason: `Visibility ${visKm} km — halt movement` }
        : vis < T.visibility.caution
          ? { key: 'vehicles', label: 'Vehicles & plant', status: 'caution', reason: `Visibility ${visKm} km — banksman, lights on` }
          : { key: 'vehicles', label: 'Vehicles & plant', status: 'go', reason: `Visibility ${visKm! >= 10 ? '10+' : visKm} km` }

  const outdoor: ActivityAssessment = storm
    ? { key: 'outdoor', label: 'Heavy outdoor work', status: 'stop', reason: 'Thunderstorm — shelter' }
    : inMiddayBan(p.time)
      ? { key: 'outdoor', label: 'Heavy outdoor work', status: 'stop', reason: 'UAE midday break 12:30–15:00' }
      : p.wbgt >= T.wbgt.stop
        ? { key: 'outdoor', label: 'Heavy outdoor work', status: 'stop', reason: `WBGT ${p.wbgt}°C — stop heavy work` }
        : p.wbgt >= T.wbgt.caution
          ? { key: 'outdoor', label: 'Heavy outdoor work', status: 'caution', reason: `WBGT ${p.wbgt}°C — ${workRest(p.wbgt)}` }
          : p.uv >= T.uvCaution
            ? { key: 'outdoor', label: 'Heavy outdoor work', status: 'caution', reason: `UV ${Math.round(p.uv)} — cover skin, shade breaks` }
            : { key: 'outdoor', label: 'Heavy outdoor work', status: 'go', reason: `WBGT ${p.wbgt}°C` }

  const pm = p.pm10 == null ? null : Math.round(p.pm10)
  const respiratory: ActivityAssessment =
    pm == null
      ? { key: 'respiratory', label: 'Dust exposure', status: 'go', reason: 'PM10 n/a' }
      : pm >= T.pm10.stop
        ? { key: 'respiratory', label: 'Dust exposure', status: 'stop', reason: `PM10 ${pm} µg/m³ — FFP2 masks, limit exposure` }
        : pm >= T.pm10.caution
          ? { key: 'respiratory', label: 'Dust exposure', status: 'caution', reason: `PM10 ${pm} µg/m³ — dust masks advised` }
          : { key: 'respiratory', label: 'Dust exposure', status: 'go', reason: `PM10 ${pm} µg/m³` }

  return [crane, height, vehicles, outdoor, respiratory]
}

/* ── Hazard windows for the 24 h timeline ───────────────────────── */

export interface HazardWindow {
  hazard: string
  status: Status
  from:   string  // "HH:00"
  to:     string  // "HH:00" (end of last affected hour)
}

const HAZARD_NAME: Record<ActivityKey, string> = {
  crane:       'High gusts (crane limit)',
  height:      'Wind / rain at height',
  vehicles:    'Low visibility',
  outdoor:     'Heat stress',
  respiratory: 'Dust (PM10)',
}

function nextHour(time: string): string {
  const h = (Number(time.slice(11, 13)) + 1) % 24
  return `${String(h).padStart(2, '0')}:00`
}

/** Groups consecutive non-GO hours per activity into readable windows. */
export function hazardWindows(hourly: WeatherPoint[]): HazardWindow[] {
  const perHour = hourly.map(assessActivities)
  const windows: HazardWindow[] = []
  const keys: ActivityKey[] = ['crane', 'height', 'vehicles', 'outdoor', 'respiratory']

  for (const key of keys) {
    let start = -1
    let status: Status = 'go'
    for (let i = 0; i <= perHour.length; i++) {
      const s = i < perHour.length ? perHour[i].find(x => x.key === key)!.status : 'go'
      if (s !== 'go') {
        if (start < 0) start = i
        status = worst([status, s])
      } else if (start >= 0) {
        windows.push({
          hazard: HAZARD_NAME[key],
          status,
          from:   hourLabel(hourly[start].time),
          to:     nextHour(hourly[i - 1].time),
        })
        start = -1
        status = 'go'
      }
    }
  }

  return windows.sort((a, b) => RANK[b.status] - RANK[a.status])
}

/** Worst status across all activities, hour by hour. */
export function hourlyWorst(hourly: WeatherPoint[]): Array<{ time: string; status: Status; summary: string }> {
  return hourly.map(p => {
    const list = assessActivities(p)
    const status = worst(list.map(a => a.status))
    const issues = list.filter(a => a.status !== 'go').map(a => `${a.label}: ${a.reason}`)
    return { time: p.time, status, summary: issues.length ? issues.join('\n') : 'All clear' }
  })
}
