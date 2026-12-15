/* "i" popup content per page: every component on the page, tagged
     required    base scope, from ADNOC's answers (Q1–Q22) and clarifications (C-1…C-3)
     optional    priced separately (O-1…O-4, see OPTIONS in config)
     additional  outside the proposed scope; shown on the full platform only
   C-1 station count (4 main plant, 9 well pads) · C-2 data paths · C-3 no remote access (Q17) */
import { scopePath, type Features, type OptionKey } from './config'

export type Scope = 'required' | 'optional' | 'additional'
export interface Component {
  title: string
  desc: string
  scope: Scope
  /** questionnaire / clarification reference (required items) */
  ref?: string
  /** optional item key (optional items) */
  option?: OptionKey
  /** module flag (additional items: shown only when the edition has it) */
  feature?: keyof Features
}
export interface PageInfo { title: string; intro: string; items: Component[] }

const AI_ASK: Component = { title: 'Ask AI', desc: 'Questions about this page answered by the on-site AI assistant.', scope: 'optional', option: 'ai' }

export const PAGE_INFO: Record<string, PageInfo> = {
  '/wm': {
    title: 'Command Center',
    intro: 'One screen for the control room: station conditions, heat-stress zones, safety actions and the timeline.',
    items: [
      { title: 'Site conditions from the DCS', desc: 'Air temperature, humidity, wind and pressure from the 13 stations, read from Experion R530.', scope: 'required', ref: 'Q1–Q7 · C-1' },
      { title: 'Heat stress by station', desc: 'TWL zone for every station, with the worst zone on site.', scope: 'required', ref: 'Q2' },
      { title: 'Safety actions', desc: 'Suggested PAGA announcements (Tyco ACE 100) and Red Zone boom barrier restriction (EBI R600).', scope: 'required', ref: 'Q11–Q14' },
      { title: 'Station status', desc: 'Stations reporting and offline, from the data age of each value.', scope: 'required', ref: 'Q4' },
      { title: 'Regional map', desc: 'Al Dhafra map with every station and its zone.', scope: 'required' },
      { title: 'Timeline and outlook', desc: 'Recorded conditions hour by hour; a site forecast only through a method ADNOC accepts.', scope: 'required', ref: 'Q16' },
      { title: 'Plant Digital Twin', desc: '3D plant model with stations, gates, cameras and live zone colours.', scope: 'optional', option: 'twin' },
      { title: 'AI assistant', desc: 'Operator assistant on site: questions, summaries and PAGA wording. Never sends actions itself.', scope: 'optional', option: 'ai' },
      { title: 'Cameras', desc: 'Selected cameras from Honeywell DVM, view-only.', scope: 'optional', option: 'cctv' },
      { title: 'Journey decisions', desc: 'GO / CAUTION / STOP per road from visibility.', scope: 'additional', feature: 'journeys' },
      { title: 'Dust storm tracking', desc: 'Shamal front, airborne dust and visibility.', scope: 'additional', feature: 'dustStorm' },
      { title: 'H2S muster guidance', desc: 'Upwind / downwind muster points from the wind direction.', scope: 'additional', feature: 'h2sDrill' },
    ],
  },
  '/wm/journeys': {
    title: 'CCTV',
    intro: 'Selected plant cameras through Honeywell DVM, view-only. This page is optional item O-3.',
    items: [
      { title: 'Honeywell DVM cameras', desc: 'View-only access to selected outdoor cameras of the about 700; recording stays in DVM.', scope: 'optional', option: 'cctv' },
      { title: 'Camera wall', desc: 'Selected cameras side by side; click to enlarge.', scope: 'optional', option: 'cctv' },
      AI_ASK,
      { title: 'Journey control', desc: 'Departure decisions per road from visibility, with the journey log.', scope: 'additional', feature: 'journeys' },
    ],
  },
  '/wm/stations': {
    title: 'Weather Stations',
    intro: 'The 13 installed stations, what they measure and how their data reaches Heatguard.',
    items: [
      { title: 'Installed stations', desc: '4 Vaisala at the main plant (QML201 logger) and 9 Muir Matheson at the well pads (CR1000 logger).', scope: 'required', ref: 'Q1 · Q3 · C-1' },
      { title: 'Sensors', desc: 'Temperature, humidity, wind and pressure: Vaisala HMT333, HMT337, WMT703, PMT16A; Windsonic60, HygroVUE10, BaroVUE10.', scope: 'required', ref: 'Q2' },
      { title: 'Two data paths, one source', desc: 'Main plant: stations → dedicated WMS system → Modbus → DCS. Well pads: analogue, directly to the DCS. Heatguard reads all 13 from Experion R530.', scope: 'required', ref: 'Q4–Q8 · C-2' },
      { title: 'Station map', desc: 'Stations coloured by heat-stress zone.', scope: 'required' },
      { title: 'Offline detection', desc: 'Stale stations are flagged and left out of decisions.', scope: 'required' },
      { title: 'Own data history', desc: 'With no plant historian, Heatguard keeps the station history from commissioning.', scope: 'required', ref: 'Q9 · Q10' },
      AI_ASK,
      { title: 'New sensors', desc: 'Black-globe, visibility and dust sensors, and the coverage view.', scope: 'additional', feature: 'newSensors' },
      { title: 'Visibility and dust readings', desc: 'Per-station visibility and airborne dust.', scope: 'additional', feature: 'dustStorm' },
    ],
  },
  '/wm/twl': {
    title: 'Heat Stress (TWL)',
    intro: 'Thermal Work Limit per station with zone-based work/rest, hydration and controls.',
    items: [
      { title: 'TWL from station data', desc: 'Calculated from air temperature, humidity, wind and pressure of the installed stations.', scope: 'required', ref: 'Q2' },
      { title: 'Zones & alerting', desc: 'Unrestricted / Acclimatisation / Buffer / Withdrawal, with PAGA and barrier actions.', scope: 'required', ref: 'Q11–Q14' },
      { title: 'Globe estimation', desc: 'No globe sensor is installed, so globe temperature is estimated from the sun position, wind and air temperature (marked “est.”).', scope: 'required', ref: 'Q2' },
      { title: 'Configurable controls', desc: 'Work/rest, hydration and controls editable to match ADNOC’s approved procedure.', scope: 'required' },
      { title: 'Heatwave view', desc: 'Summer conditions to review zones and controls ahead of the season.', scope: 'required' },
      AI_ASK,
      { title: 'Field TWL beacons', desc: 'One Ex beacon per station showing the zone in the field.', scope: 'additional', feature: 'beacons' },
    ],
  },
  '/wm/forecast': {
    title: 'Predictive & AI',
    intro: 'Risk windows and trends ahead. Outside the proposed scope.',
    items: [
      { title: 'Risk windows', desc: 'Upcoming periods of heat, wind or low visibility.', scope: 'additional', feature: 'predictive' },
      { title: 'Emerging trends', desc: 'Changes in the forecast worth acting on.', scope: 'additional', feature: 'predictive' },
    ],
  },
  '/wm/alerts': {
    title: 'Alerts & PAGA',
    intro: 'Active alerts, PAGA announcements and Red Zone access actions, by operator approval or the approved cause & effect.',
    items: [
      { title: 'PAGA announcements', desc: 'Pre-recorded messages and tones to one or more zones through Tyco ACE 100.', scope: 'required', ref: 'Q11 · Q12' },
      { title: 'Red Zone boom barrier', desc: 'Entry restriction through Honeywell EBI R600.', scope: 'required', ref: 'Q13 · Q14' },
      { title: 'Alert management', desc: 'Critical / warning alerts with acknowledgement for the ERT operator.', scope: 'required', ref: 'Q9' },
      { title: 'Cause & effect', desc: 'Operator approval by default; automatic only for rows of the HSE-approved matrix.', scope: 'required' },
      { title: 'Message preview', desc: 'Hear the announcement before it is sent.', scope: 'required' },
      { title: 'Audit trail', desc: 'Who approved what and when, ready for export.', scope: 'required' },
      { title: 'Barrier extension', desc: 'Security Gates 1, 2 and the Sulphur gate added to the cause & effect.', scope: 'optional', option: 'gates' },
      AI_ASK,
      { title: 'NCM weather warnings', desc: 'Heavy-rain and high-wind warnings with PAGA messages.', scope: 'additional', feature: 'ncm' },
      { title: 'Visibility and dust alerts', desc: 'Journey STOP / CAUTION and dust alerts.', scope: 'additional', feature: 'journeys' },
    ],
  },
  '/wm/integrations': {
    title: 'Integrations',
    intro: 'How Heatguard connects to the plant systems inside the OT boundary.',
    items: [
      { title: 'Plant systems', desc: 'Experion R530 (Modbus TCP), Tyco ACE 100 PAGA, EBI R600 (BACnet / Modbus).', scope: 'required', ref: 'Q7–Q13' },
      { title: 'Station data paths', desc: 'Main-plant WMS system to the DCS over Modbus; well pads analogue to the DCS.', scope: 'required', ref: 'Q4 · C-2' },
      { title: 'No external route, no remote access', desc: 'Data diode; installation, support and updates on site.', scope: 'required', ref: 'Q16 · Q17 · C-3' },
      { title: 'Hosting', desc: 'No new server: Heatguard runs on an ADNOC virtual platform with rack space, ports and UPS available.', scope: 'required', ref: 'Q18 · Q19' },
      { title: 'Connector health', desc: 'Polling status and latency per interface.', scope: 'required' },
      { title: 'Honeywell DVM', desc: 'View-only camera access.', scope: 'optional', option: 'cctv' },
      { title: 'AI on site', desc: 'Runs on the ADNOC virtual platform, no cloud, no internet.', scope: 'optional', option: 'ai' },
      { title: 'Beacons, new sensors, NCM', desc: 'Interfaces for the additional modules.', scope: 'additional', feature: 'newSensors' },
    ],
  },
  '/wm/reports': {
    title: 'Reports',
    intro: 'Shift handover, questionnaire coverage, BOQ, optional items and implementation plan.',
    items: [
      { title: 'Shift handover report', desc: 'Conditions, zones, alerts and the next 12 h; print or CSV.', scope: 'required' },
      { title: 'Questionnaire coverage', desc: 'Where each part of ADNOC’s answers and clarifications is handled.', scope: 'required', ref: 'Q1–Q22 · C-1–C-3' },
      { title: 'Preliminary BOQ', desc: 'Base scope: licence, services, support, interface cabinet.', scope: 'required' },
      { title: 'Phases, assumptions, survey items', desc: 'Plan, assumptions to confirm and items needing site approval.', scope: 'required' },
      { title: 'Optional items', desc: 'Digital Twin (10 days), AI assistant (7 days), CCTV (5 days), barrier extension (3 days).', scope: 'optional', option: 'twin' },
      { title: 'AI summary', desc: 'Handover written by the on-site AI assistant.', scope: 'optional', option: 'ai' },
    ],
  },
  '/wm/settings': {
    title: 'Settings',
    intro: 'Limits, automatic actions and camera streams.',
    items: [
      { title: 'Cause & effect', desc: 'Approval or automatic mode per row for PAGA and barrier actions, enabled with the HSE-approved C&E reference.', scope: 'required', ref: 'Q11–Q14' },
      { title: 'Decision limits', desc: 'Crane gust limits; changing a limit updates alerts and PAGA suggestions immediately.', scope: 'required' },
      { title: 'TWL zones and controls', desc: 'Zone limits, work/rest and hydration per ADNOC’s procedure.', scope: 'required', ref: 'Q2' },
      { title: 'Camera sources', desc: 'Plant cameras through Honeywell DVM.', scope: 'optional', option: 'cctv' },
      { title: 'AI voice', desc: 'Voice for spoken AI replies.', scope: 'optional', option: 'ai' },
      { title: 'Visibility and dust limits', desc: 'Journey GO / STOP and dust limits.', scope: 'additional', feature: 'journeys' },
    ],
  },
}

export function pageInfoFor(pathname: string, f: Features): PageInfo | undefined {
  const p = scopePath(pathname)
  const info = PAGE_INFO[p] ?? PAGE_INFO[Object.keys(PAGE_INFO).filter(k => k !== '/wm' && p.startsWith(k))[0] ?? '']
  if (!info) return undefined
  // additional modules appear only where the edition has them; optional items only when that module is on (the AI)
  return { ...info, items: info.items.filter(i => (i.scope !== 'additional' || (i.feature && f[i.feature])) && (i.option !== 'ai' || f.ai)) }
}
