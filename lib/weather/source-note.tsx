/* Small attribution line shown under the weather widgets.
   Edit the equipment list here — it appears everywhere at once. */

export const WEATHER_DATA_SOURCE = 'Open-Meteo · CAMS air quality (modelled)'

export const SITE_SENSOR_EQUIPMENT = [
  'Vaisala WXT536',
  'Davis Vantage Pro2',
  'Kestrel 5400 Heat Stress Tracker',
]

export function WeatherSourceNote({ className = '' }: { className?: string }) {
  return (
    <p className={`text-[9px] leading-snug text-gray-400 ${className}`}>
      Data: {WEATHER_DATA_SOURCE}.{' '}
      On-site sensor options: {SITE_SENSOR_EQUIPMENT.join(' · ')}.
    </p>
  )
}
