/* "i" popup content per page: what ADNOC's answers cover vs. what Heatguard adds on top */

export interface Feature { title: string; desc: string; ref?: string }
export interface PageInfo { title: string; intro: string; doc: Feature[]; extra: Feature[] }

export const PAGE_INFO: Record<string, PageInfo> = {
  '/wm': {
    title: 'Command Center',
    intro: 'One screen for the control room: station conditions, heat-stress zones, safety actions and the 7-day outlook.',
    doc: [
      { title: 'Site conditions from the DCS', desc: 'Air temperature, humidity, wind and pressure from the Vaisala and Muir Matheson stations, read from Experion R530.', ref: 'Q1–Q7' },
      { title: 'Heat stress by station', desc: 'TWL zone for every station, with the worst zone on site.', ref: 'Q2' },
      { title: 'Safety actions', desc: 'Suggested PAGA announcements (Tyco ACE 100) and Red Zone boom barrier restriction (EBI R600).', ref: 'Q11–Q14' },
    ],
    extra: [
      { title: '3D digital twin', desc: 'Interactive plant model with stations, gates, cameras and live zone colours.' },
      { title: 'Regional map', desc: 'Al Dhafra map with every station and its zone.' },
      { title: '7-day outlook', desc: 'Site forecast of air temperature and TWL to plan work ahead.' },
    ],
  },
  '/wm/journeys': {
    title: 'CCTV',
    intro: 'Selected plant cameras through Honeywell DVM, view-only.',
    doc: [
      { title: 'Honeywell DVM cameras', desc: 'View-only access to selected outdoor cameras; recording stays in DVM.', ref: 'Q22' },
    ],
    extra: [
      { title: 'Camera wall', desc: 'Selected cameras side by side; click to enlarge.' },
    ],
  },
  '/wm/stations': {
    title: 'Weather Stations',
    intro: 'The installed stations, what they measure and how their data reaches Heatguard.',
    doc: [
      { title: 'Installed stations', desc: 'Vaisala at the main plant (QML201 logger) and Muir Matheson at the well pads (CR1000 logger).', ref: 'Q1 · Q3' },
      { title: 'Sensors', desc: 'Temperature, humidity, wind and pressure: Vaisala HMT333, HMT337, WMT703, PMT16A; Windsonic60, HygroVUE10, BaroVUE10.', ref: 'Q2' },
      { title: 'Data from the control system', desc: 'Vaisala over Modbus TCP and Muir Matheson over analogue both reach Experion R530; Heatguard reads them over Modbus TCP.', ref: 'Q4–Q8' },
    ],
    extra: [
      { title: 'Station map', desc: 'Stations coloured by heat-stress zone.' },
      { title: 'Offline detection', desc: 'Stale stations are flagged and left out of decisions.' },
      { title: 'Own data history', desc: 'With no plant historian, Heatguard keeps the station history from commissioning.' },
    ],
  },
  '/wm/twl': {
    title: 'Heat Stress (TWL)',
    intro: 'Thermal Work Limit per station with zone-based work/rest, hydration and controls.',
    doc: [
      { title: 'TWL from station data', desc: 'Calculated from air temperature, humidity, wind and pressure of the installed stations.', ref: 'Q2' },
      { title: 'Zones & alerting', desc: 'Unrestricted / Acclimatisation / Buffer / Withdrawal, with PAGA and barrier actions.', ref: 'Q11–Q14' },
    ],
    extra: [
      { title: 'Globe estimation', desc: 'No globe sensor is installed, so globe temperature is estimated from the sun position, wind and air temperature (marked “est.”).' },
      { title: 'Configurable controls', desc: 'Work/rest, hydration and controls editable to match ADNOC’s approved procedure.' },
      { title: 'Heatwave view', desc: 'Summer conditions to review zones and controls ahead of the season.' },
    ],
  },
  '/wm/alerts': {
    title: 'Alerts & PAGA',
    intro: 'Active alerts, PAGA announcements and Red Zone access actions, by operator approval or the approved cause & effect.',
    doc: [
      { title: 'PAGA announcements', desc: 'Pre-recorded messages and tones to one or more zones through Tyco ACE 100.', ref: 'Q11 · Q12' },
      { title: 'Red Zone boom barrier', desc: 'Entry restriction through Honeywell EBI R600; Security Gates 1, 2 and Sulphur can be added.', ref: 'Q13 · Q14' },
      { title: 'Alert management', desc: 'Critical / warning alerts with acknowledgement for the ERT operator.', ref: 'Q9' },
    ],
    extra: [
      { title: 'Cause & effect', desc: 'Operator approval by default; automatic only for rows of the HSE-approved matrix.' },
      { title: 'Message preview', desc: 'Hear the announcement before it is sent.' },
      { title: 'Audit trail', desc: 'Who approved what and when, ready for export.' },
    ],
  },
  '/wm/integrations': {
    title: 'Integrations',
    intro: 'How Heatguard connects to the plant systems inside the OT boundary.',
    doc: [
      { title: 'Plant systems', desc: 'Experion R530 (Modbus TCP), Tyco ACE 100 PAGA, EBI R600 (BACnet / Modbus), Honeywell DVM.', ref: 'Q7–Q13 · Q22' },
      { title: 'No external route', desc: 'Data diode, no remote access; support and updates on site.', ref: 'Q16 · Q17' },
      { title: 'Hosting', desc: 'No new server: Heatguard runs on an ADNOC virtual platform with rack space, ports and UPS available.', ref: 'Q18 · Q19' },
    ],
    extra: [
      { title: 'Connector health', desc: 'Polling status and latency per interface.' },
    ],
  },
  '/wm/reports': {
    title: 'Reports',
    intro: 'Shift handover, questionnaire coverage, BOQ and implementation plan.',
    doc: [
      { title: 'Questionnaire coverage', desc: 'Where each part of ADNOC’s answers is handled.', ref: 'Q1–Q22' },
      { title: 'Preliminary BOQ', desc: 'Software, services, integration items and the Digital Twin.' },
      { title: 'Phases, assumptions, survey items', desc: 'Plan, assumptions to confirm and items needing site approval.' },
    ],
    extra: [
      { title: 'Shift handover report', desc: 'Conditions, zones, alerts and the next 12 h; print or CSV.' },
    ],
  },
  '/wm/settings': {
    title: 'Settings',
    intro: 'Limits, automatic actions and camera streams.',
    doc: [
      { title: 'Cause & effect', desc: 'Approval or automatic mode per row for PAGA and barrier actions, enabled with the HSE-approved C&E reference.', ref: 'Q11–Q14' },
      { title: 'Camera sources', desc: 'Plant cameras through Honeywell DVM.', ref: 'Q22' },
    ],
    extra: [
      { title: 'Instant re-evaluation', desc: 'Changing a limit updates alerts and PAGA suggestions immediately.' },
    ],
  },
}

export function pageInfoFor(pathname: string): PageInfo | undefined {
  // on wm.heatguard.ae the browser path has no /wm prefix
  const clean = pathname.replace(/\/$/, '') || '/'
  const p = clean === '/' ? '/wm' : clean.startsWith('/wm') ? clean : `/wm${clean}`
  return PAGE_INFO[p] ?? PAGE_INFO[Object.keys(PAGE_INFO).filter(k => k !== '/wm' && p.startsWith(k))[0] ?? '']
}
