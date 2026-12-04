/* ──────────────────────────────────────────────────────────────────
   "Shamal dust storm" demo scenario: a dust front advancing from the
   north-west across Al Dhafra towards the plant. Deterministic so the
   map, the 3D twin, CCTV, journeys and the AI all agree.
────────────────────────────────────────────────────────────────── */

export const STORM = {
  fromDeg:     315,   // wind/storm comes FROM the north-west
  speedKmh:    38,
  arrivalHour: 8,     // front reaches the plant at slider hour 8
  rampKm:      8,
  coreKm:      230,   // ≈ 6 h of dense dust at a fixed point
  tailKm:      140,
  hours:       36,
}

const toRad = (d: number) => (d * Math.PI) / 180
// unit vector pointing where the storm is going (towards SE)
const UX = Math.sin(toRad(STORM.fromDeg + 180))
const UY = Math.cos(toRad(STORM.fromDeg + 180))

export function axis(eastKm: number, northKm: number) {
  return {
    along:   eastKm * UX + northKm * UY,          // + = further downstream (SE)
    lateral: -eastKm * UY + northKm * UX,
  }
}

/** Distance (km) the point is BEHIND the front at hour h (negative = front not arrived yet). */
export function behindFront(eastKm: number, northKm: number, h: number): number {
  const front = STORM.speedKmh * (h - STORM.arrivalHour)
  return front - axis(eastKm, northKm).along
}

export interface StormPoint {
  dust:     number   // µg/m³
  windKmh:  number | null  // null = keep base wind
  gustKmh:  number | null
  windDir:  number | null
  dTa:      number
  dRh:      number
  solarFactor: number
}

export function stormAt(eastKm: number, northKm: number, h: number): StormPoint {
  const d = behindFront(eastKm, northKm, h)
  const lat = axis(eastKm, northKm).lateral
  const peak = 7000 + 14000 * (0.5 + 0.5 * Math.sin(lat / 7 + 0.6)) * (0.8 + 0.2 * Math.sin(lat * 0.9 + 1))
  const pulse = 0.82 + 0.18 * Math.sin(h * 1.3 + lat * 0.4)
  const { rampKm, coreKm, tailKm } = STORM

  let dust = 90
  if (d < -60) dust = 90
  else if (d < 0) dust = 90 + 260 * Math.exp(d / 15)
  else if (d < rampKm) dust = 350 + (peak * pulse - 350) * (d / rampKm)
  else if (d < coreKm) dust = peak * pulse
  else if (d < coreKm + tailKm * 3) dust = Math.max(90, peak * pulse * Math.exp(-(d - coreKm) / tailKm))

  let windKmh: number | null = null
  let gustKmh: number | null = null
  let windDir: number | null = null
  if (d >= -15 && d < 25)                 { windKmh = 48; gustKmh = 78; windDir = STORM.fromDeg }
  else if (d >= 25 && d < coreKm)         { windKmh = 38; gustKmh = 60; windDir = STORM.fromDeg + 5 * Math.sin(h) }
  else if (d >= coreKm && d < coreKm + tailKm * 2) {
    const k = 1 - (d - coreKm) / (tailKm * 2)
    windKmh = 18 + 16 * k; gustKmh = 28 + 20 * k; windDir = STORM.fromDeg
  }

  const inStorm = d >= 0 && d < coreKm + tailKm
  return {
    dust,
    windKmh, gustKmh, windDir,
    dTa: inStorm ? -3.5 : 0,
    dRh: inStorm ? 6 : 0,
    solarFactor: Math.exp(-dust / 5000),
  }
}

export type StormPhase = 'clear' | 'approaching' | 'impact' | 'clearing'

export function stormPhase(h: number): { phase: StormPhase; label: string; etaHours: number | null; frontKm: number } {
  const d = behindFront(0, 0, h)
  const frontKm = Math.round(-d)
  if (d < -60) return { phase: 'clear', label: `Storm front ${Math.round(-d)} km NW`, etaHours: Math.round(-d / STORM.speedKmh), frontKm }
  if (d < 0)   return { phase: 'approaching', label: `Dust front approaching · ETA ${Math.max(0, -d / STORM.speedKmh).toFixed(1)} h`, etaHours: -d / STORM.speedKmh, frontKm }
  if (d < STORM.coreKm) return { phase: 'impact', label: 'Dust storm over the plant', etaHours: 0, frontKm }
  if (d < STORM.coreKm + STORM.tailKm * 2) return { phase: 'clearing', label: 'Storm passing · clearing', etaHours: null, frontKm }
  return { phase: 'clear', label: 'Storm has passed', etaHours: null, frontKm }
}
