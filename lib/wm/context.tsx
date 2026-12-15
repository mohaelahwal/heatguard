'use client'

import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from 'react'
import { DEFAULT_THRESHOLDS, DEFAULT_ZONE_CONTROLS, EDITION_BASE, EDITION_FEATURES, causeEffectFor, type CauseEffect, type Edition, type Features, type Thresholds, type TwlZone, type ZoneControl } from './config'
import { computeSnapshot, ncmAlert, sortAlerts, type Decision, type Mode, type NcmWarning, type Snapshot } from './snapshot'
import { fetchBaseForecast, heatwaveBase, nowIndex, syntheticBase, type BaseHour } from './weather'

/** 7-day horizon (day selector on the timeline) */
export const HOURS = 168

/** Automatic actions: off by default; per cause-and-effect row once the HSE-approved C&E reference is entered */
export interface Automation {
  enabled: boolean
  approvalRef: string
  rows: Record<string, { paga?: boolean; access?: boolean }>
}

export interface WmSettings {
  thresholds: Thresholds
  zones: Record<TwlZone, ZoneControl>
  cameraUrls: Record<string, string>
  voice: 'alloy' | 'verse' | 'sage' | 'coral'
  automation: Automation
}

const DEFAULT_SETTINGS: WmSettings = {
  thresholds: DEFAULT_THRESHOLDS,
  zones: DEFAULT_ZONE_CONTROLS,
  cameraUrls: {},
  voice: 'alloy',
  automation: { enabled: false, approvalRef: '', rows: {} },
}

/** How an alert's PAGA / access effects run under the current settings */
export function actionModeFor(a: Automation, alertId: string): { ce?: CauseEffect; autoPaga: boolean; autoAccess: boolean } {
  const ce = causeEffectFor(alertId)
  const row = ce ? a.rows[ce.id] : undefined
  const on = a.enabled && a.approvalRef.trim().length > 0
  return { ce, autoPaga: !!(on && ce?.paga && row?.paga), autoAccess: !!(on && ce?.access && row?.access) }
}

interface Ctx {
  /** scope (/wm) or full platform (/wm/full) */
  edition: Edition
  features: Features
  /** URL prefix of this edition: '/wm' or '/wm/full' */
  basePath: string
  /** maps an in-app path ('/wm/alerts') to this edition ('/wm/full/alerts') */
  href: (path: string) => string
  modes: Mode[]
  mode: Mode
  setMode: (m: Mode) => void
  hour: number
  setHour: (h: number) => void
  maxHour: number
  /** timeline index of the current hour (the horizon starts at 00:00 today) */
  nowHour: number
  playing: boolean
  setPlaying: (p: boolean) => void
  base: BaseHour[] | null
  liveError: string | null
  snapshot: Snapshot | null
  snapshotAt: (h: number) => Snapshot | null
  /** worst journey decision + snapshot-lite per hour, for strips/charts */
  strip: { decision: Decision; snap: Snapshot }[]
  settings: WmSettings
  updateSettings: (patch: Partial<WmSettings>) => void
  resetSettings: () => void
  /** NCM bulletins entered by the control room (active until cleared) */
  ncmManual: NcmWarning[]
  addNcm: (w: Omit<NcmWarning, 'id' | 'source'>) => void
  clearNcm: (id: string) => void
}

const WmContext = createContext<Ctx | null>(null)

/** where each mode opens: dust storm at 06:00 today (front reaches the plant ~08:00), heatwave at 10:00, live at the current hour */
function startHour(m: Mode, nowHour: number) {
  return m === 'storm' ? 6 : m === 'heat' ? 10 : nowHour
}

function load<T>(key: string, fallback: T): T {
  try {
    const raw = localStorage.getItem(key)
    return raw ? { ...fallback, ...JSON.parse(raw) } : fallback
  } catch { return fallback }
}
function save(key: string, value: unknown) {
  try { localStorage.setItem(key, JSON.stringify(value)) } catch { /* storage unavailable */ }
}

export function WmProvider({ children, edition = 'scope' }: { children: ReactNode; edition?: Edition }) {
  const features = EDITION_FEATURES[edition]
  const basePath = EDITION_BASE[edition]
  const modes = modesFor(features)
  const defaultMode = defaultModeFor(features)
  const prefsKey = edition === 'scope' ? 'wm:prefs' : `wm:prefs:${edition}`
  const href = useCallback((path: string) => (path === '/wm' ? basePath : path.startsWith('/wm/') ? `${basePath}${path.slice(3)}` : path), [basePath])
  const [mode, setModeState] = useState<Mode>(defaultMode)
  const [hour, setHourState] = useState(0)
  const [playing, setPlaying] = useState(false)
  const [live, setLive] = useState<BaseHour[] | null>(null)
  const [liveError, setLiveError] = useState<string | null>(null)
  const [settings, setSettings] = useState<WmSettings>(DEFAULT_SETTINGS)

  // restore per-viewer preferences
  useEffect(() => {
    const prefs = load<{ mode: Mode }>(prefsKey, { mode: defaultMode })
    if (modes.includes(prefs.mode)) setModeState(prefs.mode)
    setSettings(load('wm:settings', DEFAULT_SETTINGS))
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  // live forecast for the site, refreshed every 15 min
  useEffect(() => {
    let alive = true
    const get = () => fetchBaseForecast(HOURS)
      .then(b => { if (alive) { setLive(b); setLiveError(null) } })
      .catch(e => { if (alive) { setLiveError(String(e?.message ?? e)); setLive(prev => prev ?? syntheticBase(HOURS)) } })
    get()
    const t = setInterval(get, 15 * 60e3)
    return () => { alive = false; clearInterval(t) }
  }, [])

  const baseHours = useMemo<BaseHour[] | null>(() => {
    if (mode === 'heat') return heatwaveBase(HOURS)
    return live
  }, [mode, live])

  // storm passes over the plant on day 1, then the remaining days continue on the base forecast
  const maxHour = HOURS - 1
  const nowHour = useMemo(() => nowIndex(live), [live])

  // open on the current hour once data arrives; the storm (≈08:00) is then this morning
  const [started, setStarted] = useState(false)
  useEffect(() => {
    if (started || !live) return
    setStarted(true)
    setHourState(h => (h === 0 ? startHour(mode, nowHour) : h))
  }, [live, started, mode, nowHour])

  const setMode = useCallback((m: Mode) => {
    setModeState(m)
    setHourState(startHour(m, nowHour))
    setPlaying(false)
    save(prefsKey, { mode: m })
  }, [nowHour, prefsKey])

  const setHour = useCallback((h: number) => setHourState(Math.max(0, Math.min(maxHour, Math.round(h)))), [maxHour])

  // timeline playback
  useEffect(() => {
    if (!playing) return
    const t = setInterval(() => setHourState(h => (h >= maxHour ? 0 : h + 1)), 900)
    return () => clearInterval(t)
  }, [playing, maxHour])

  const snapshotAt = useCallback(
    (h: number) => (baseHours ? computeSnapshot(baseHours, h, mode, settings.thresholds, settings.zones, true, features) : null),
    [baseHours, mode, settings.thresholds, settings.zones, features],
  )
  const [ncmManual, setNcmManual] = useState<NcmWarning[]>([])
  const addNcm = useCallback((w: Omit<NcmWarning, 'id' | 'source'>) =>
    setNcmManual(list => [...list, { ...w, id: `op-${Date.now().toString(36)}`, source: 'operator' }]), [])
  const clearNcm = useCallback((id: string) => setNcmManual(list => list.filter(w => w.id !== id)), [])

  const snapshot = useMemo(() => {
    const snap = snapshotAt(hour)
    if (!snap || ncmManual.length === 0) return snap
    return { ...snap, ncm: [...ncmManual, ...snap.ncm], alerts: sortAlerts([...snap.alerts, ...ncmManual.map(ncmAlert)]) }
  }, [snapshotAt, hour, ncmManual])

  const strip = useMemo(() => {
    if (!baseHours) return []
    return Array.from({ length: maxHour + 1 }, (_, i) => {
      const snap = computeSnapshot(baseHours, i, mode, settings.thresholds, settings.zones, false, features)
      // journeys in scope: colour by route decision; otherwise by the worst TWL zone
      const decision: Decision = features.journeys
        ? (snap.routes.some(r => r.decision === 'stop') ? 'stop' : snap.routes.some(r => r.decision === 'caution') ? 'caution' : 'go')
        : (snap.plant.worstZone === 'withdrawal' ? 'stop' : snap.plant.worstZone === 'buffer' ? 'caution' : 'go')
      return { decision, snap }
    })
  }, [baseHours, mode, maxHour, settings.thresholds, settings.zones, features])

  const updateSettings = useCallback((patch: Partial<WmSettings>) => {
    setSettings(prev => {
      const next = { ...prev, ...patch }
      save('wm:settings', next)
      return next
    })
  }, [])
  const resetSettings = useCallback(() => { setSettings(DEFAULT_SETTINGS); save('wm:settings', DEFAULT_SETTINGS) }, [])

  return (
    <WmContext.Provider value={{
      edition, features, basePath, href, modes,
      mode, setMode, hour, setHour, maxHour, nowHour, playing, setPlaying,
      base: baseHours, liveError, snapshot, snapshotAt, strip, settings, updateSettings, resetSettings,
      ncmManual, addNcm, clearNcm,
    }}>
      {children}
    </WmContext.Provider>
  )
}

export function useWm() {
  const ctx = useContext(WmContext)
  if (!ctx) throw new Error('useWm must be used inside <WmProvider>')
  return ctx
}

/** modes offered in the header (dust storm only when visibility and dust are in scope) */
export function modesFor(f: Features): Mode[] { return f.dustStorm ? ['live', 'storm', 'heat'] : ['live', 'heat'] }
function defaultModeFor(f: Features): Mode { return f.dustStorm ? 'storm' : 'heat' }

/** feature flags of the current edition */
export function useFeatures() { return useWm().features }

export const MODE_LABEL: Record<Mode, string> = {
  live:  'Live',
  storm: 'Shamal dust storm',
  heat:  'Summer heatwave',
}
