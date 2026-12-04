/* ──────────────────────────────────────────────────────────────────
   Heat-stress & visibility physics used by Heatguard Weather Monitoring.
   These are engineering approximations for a demo / preliminary design;
   final TWL implementation must follow the customer-approved procedure
   and be validated against measured black-globe data.
────────────────────────────────────────────────────────────────── */
import { DEFAULT_ZONE_CONTROLS, type TwlZone, type ZoneControl } from './config'

/** Saturation vapour pressure, kPa (Magnus–Tetens). */
export function satVp(tC: number): number {
  return 0.61078 * Math.exp((17.27 * tC) / (tC + 237.3))
}

/** Natural wet-bulb approximation (Stull 2011), °C. */
export function wetBulb(tC: number, rh: number): number {
  const r = Math.max(1, Math.min(99, rh))
  return (
    tC * Math.atan(0.151977 * Math.sqrt(r + 8.313659)) +
    Math.atan(tC + r) - Math.atan(r - 1.676331) +
    0.00391838 * Math.pow(r, 1.5) * Math.atan(0.023101 * r) - 4.686035
  )
}

/** Estimated black-globe temperature when no globe sensor is installed, °C.
 *  Empirical: globe excess grows with solar radiation, shrinks with wind. */
export function estimateGlobe(tC: number, solarWm2: number, windMs: number): number {
  const excess = 0.019 * Math.max(0, solarWm2) * Math.pow(Math.max(0.3, windMs), -0.25)
  return tC + excess
}

/** Mean radiant temperature from a 150 mm black globe (ISO 7726), °C. */
export function meanRadiant(tg: number, ta: number, windMs: number): number {
  const v = Math.max(0.2, windMs)
  const t4 = Math.pow(tg + 273, 4) + (1.1e8 * Math.pow(v, 0.6)) / (0.95 * Math.pow(0.15, 0.4)) * (tg - ta)
  return Math.pow(Math.max(t4, 0), 0.25) - 273
}

/**
 * Thermal Work Limit (W/m²) — heat-balance approximation in the spirit of
 * Brake & Bates (2002): the metabolic rate an acclimatised, hydrated
 * worker can sustain while keeping core temperature within limits.
 * Assumes light work clothing (0.35 clo) and skin temperature 36 °C.
 */
export function twl(p: { ta: number; rh: number; windMs: number; tg: number }): number {
  const v   = Math.max(0.2, p.windMs)
  const hc  = 8.3 * Math.pow(v, 0.6)          // convective, W/m²K
  const hr  = 4.7                              // radiative, W/m²K
  const tr  = meanRadiant(p.tg, p.ta, v)
  const to  = (hc * p.ta + hr * tr) / (hc + hr) // operative temperature
  const tsk = 36
  const iCl = 0.35 * 0.155                     // m²K/W
  const dry = (tsk - to) / (iCl + 1 / (hc + hr))

  const he  = 16.5 * hc                        // Lewis relation, W/m²kPa
  const reCl = 0.010                           // clothing vapour resistance
  const pa  = (p.rh / 100) * satVp(p.ta)
  const eMax = (satVp(tsk) - pa) / (reCl + 1 / he)

  return Math.round(Math.max(60, Math.min(380, dry + eMax)))
}

export function twlZone(value: number, zones: Record<TwlZone, ZoneControl> = DEFAULT_ZONE_CONTROLS): TwlZone {
  if (value >= zones.unrestricted.min) return 'unrestricted'
  if (value >= zones.acclimatisation.min) return 'acclimatisation'
  if (value >= zones.buffer.min) return 'buffer'
  return 'withdrawal'
}

export const ZONE_RANK: Record<TwlZone, number> = { unrestricted: 0, acclimatisation: 1, buffer: 2, withdrawal: 3 }

/** Visibility (m) from airborne dust concentration (µg/m³), power-law fit
 *  to typical Gulf dust events: 500 → ~3 km, 2 000 → ~300 m, 15 000 → ~10 m. */
export function visibilityFromDust(dust: number): number {
  if (dust <= 60) return 20000
  return Math.max(2, Math.min(20000, 9.5e7 * Math.pow(dust, -1.67)))
}

export function formatVis(m: number): string {
  if (m >= 10000) return '10+ km'
  if (m >= 1000) return `${(m / 1000).toFixed(1)} km`
  return `${Math.round(m)} m`
}

export function compass(deg: number): string {
  const dirs = ['N', 'NE', 'E', 'SE', 'S', 'SW', 'W', 'NW']
  return dirs[Math.round((((deg % 360) + 360) % 360) / 45) % 8]
}
