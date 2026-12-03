'use client'

import { PieChart, Pie, Cell } from 'recharts'
import { useSiteWeather } from '@/lib/weather/use-site-weather'
import { WeatherSourceNote } from '@/lib/weather/source-note'

/* ── Gauge config ────────────────────────────────────────────────── */
// Scale 10 °C → 60 °C  (total range = 50 units)
const GAUGE_DATA = [
  { value: 20, color: '#00D15A' }, // Safe    10–30 °C
  { value: 10, color: '#F97316' }, // Warning 30–40 °C
  { value: 20, color: '#EF4444' }, // Extreme 40–60 °C
]
const TOTAL = 50

const CX = 140
const CY = 140
const IR = 76
const OR = 118

/* ── Needle math ─────────────────────────────────────────────────── */
const RADIAN = Math.PI / 180
const NR     = 5                            // base circle radius

function needlePath(wbgt: number) {
  const v   = Math.min(TOTAL, Math.max(0, wbgt - 10))   // offset from scale start (10 °C)
  const ang = 180 * (1 - v / TOTAL)
  const sin = Math.sin(-RADIAN * ang)
  const cos = Math.cos(-RADIAN * ang)
  const len = (IR + 2 * OR) / 3
  return `M ${CX + NR * sin} ${CY - NR * cos} L ${CX - NR * sin} ${CY + NR * cos} L ${CX + len * cos} ${CY + len * sin} Z`
}

/* ── Status label ────────────────────────────────────────────────── */
function gaugeLabel(v: number) {
  if (v >= 46) return { text: 'CRITICAL', color: '#9B1C1C' }
  if (v >= 41) return { text: 'DANGER',   color: '#FF3B30' }
  if (v >= 35) return { text: 'WARNING',  color: '#FF6B00' }
  if (v >= 30) return { text: 'CAUTION',  color: '#F59E0B' }
  return              { text: 'SAFE',     color: '#00A847' }
}

/* US EPA AQI bands */
function aqiLabel(v: number) {
  if (v > 300) return { text: 'hazardous',      color: '#7E0023' }
  if (v > 200) return { text: 'very unhealthy', color: '#8F3F97' }
  if (v > 150) return { text: 'unhealthy',      color: '#EF4444' }
  if (v > 100) return { text: 'sensitive grp',  color: '#FF6B00' }
  if (v > 50)  return { text: 'moderate',       color: '#D97706' }
  return              { text: 'good',           color: '#00A847' }
}

/* ── Component ───────────────────────────────────────────────────── */
export function HeatStressWidget() {
  const { data } = useSiteWeather()
  const c = data?.current

  const wbgt     = c?.wbgt ?? null
  const humidity = c ? Math.round(c.humidity) : null
  const aqi      = c?.usAqi ?? null

  const { text: labelText, color: labelColor } = wbgt == null ? { text: 'LOADING', color: '#9CA3AF' } : gaugeLabel(wbgt)
  const aqiInfo  = aqi == null ? { text: '—', color: '#9CA3AF' } : aqiLabel(aqi)
  const wbgtHot  = wbgt != null && wbgt >= 30

  return (
    <div className="bg-white rounded-3xl p-6 shadow-sm border border-slate-100">
      {/* Welcome */}
      <p className="text-[11px] text-gray-400 uppercase tracking-widest font-semibold">
        Good Morning,
      </p>
      <h2 className="text-xl font-bold text-gray-900 mb-0.5">Hey Mohaned 👋</h2>
      <p className="text-xs text-gray-400 mb-5">Safety snapshot for today.</p>

      {/* Section title */}
      <p className="text-xs font-semibold text-gray-600 text-center mb-1 uppercase tracking-wide">
        Heat Stress Index
      </p>

      {/* Gauge */}
      <div className="flex justify-center">
        <div className="relative w-[280px] h-[152px]">
          <PieChart width={280} height={152}>
            {/* Coloured arc segments */}
            <Pie
              data={GAUGE_DATA}
              cx={CX}
              cy={CY}
              startAngle={180}
              endAngle={0}
              innerRadius={IR}
              outerRadius={OR}
              dataKey="value"
              strokeWidth={0}
              isAnimationActive={false}
            >
              {GAUGE_DATA.map((entry, i) => (
                <Cell key={i} fill={entry.color} />
              ))}
            </Pie>

            {/* Needle */}
            {wbgt != null && (
              <>
                <circle cx={CX} cy={CY} r={NR} fill="#374151" />
                <path d={needlePath(wbgt)} fill="#374151" />
              </>
            )}

            {/* Edge labels */}
            <text x={10}  y={148} textAnchor="start" fill="#9CA3AF" fontSize={10} fontWeight={500}>10°C</text>
            <text x={270} y={148} textAnchor="end"   fill="#9CA3AF" fontSize={10} fontWeight={500}>60°C</text>
          </PieChart>

          {/* Centre reading */}
          <div className="absolute inset-x-0 bottom-0 flex justify-center pointer-events-none">
            <div className="bg-white/90 rounded-2xl px-5 py-2 shadow-sm flex flex-col items-center">
              <span className="text-2xl font-bold leading-none" style={{ color: labelColor }}>{wbgt ?? '—'}</span>
              <span className="text-[10px] text-gray-400 mt-0.5">°C WBGT (est.)</span>
            </div>
          </div>
        </div>
      </div>

      {/* Status badge */}
      <p
        className="text-center text-xs font-bold tracking-widest mt-1 mb-5"
        style={{ color: labelColor }}
      >
        ● {labelText}
      </p>

      {/* WBGT / Humidity / AQI blocks */}
      <div className="grid grid-cols-3 gap-2">
        <div className={wbgtHot ? 'bg-red-50 border border-red-200 rounded-2xl p-3 text-center' : 'bg-slate-50 rounded-2xl p-3 text-center'}>
          <p className={wbgtHot ? 'text-[10px] text-red-700 font-bold uppercase tracking-wide mb-1' : 'text-[10px] text-gray-400 uppercase tracking-wide font-semibold mb-1'}>WBGT</p>
          <p className={wbgtHot ? 'text-lg font-bold text-red-700 leading-none' : 'text-lg font-bold text-gray-900 leading-none'}>{wbgt ?? '—'}</p>
          <p className={wbgtHot ? 'text-[10px] text-red-500 mt-0.5' : 'text-[10px] text-gray-400 mt-0.5'}>°C</p>
        </div>
        <div className="bg-slate-50 rounded-2xl p-3 text-center">
          <p className="text-[10px] text-gray-400 uppercase tracking-wide font-semibold mb-1">Humidity</p>
          <p className="text-lg font-bold text-gray-900 leading-none">{humidity ?? '—'}</p>
          <p className="text-[10px] text-gray-400 mt-0.5">%</p>
        </div>
        <div className="bg-slate-50 rounded-2xl p-3 text-center">
          <p className="text-[10px] text-gray-400 uppercase tracking-wide font-semibold mb-1">AQI</p>
          <p className="text-lg font-bold leading-none" style={{ color: aqiInfo.color }}>{aqi ?? '—'}</p>
          <p className="text-[10px] text-gray-400 mt-0.5">{aqiInfo.text}</p>
        </div>
      </div>

      <WeatherSourceNote className="mt-3 text-center" />
    </div>
  )
}
