/* "i" popup content per page: what the briefing asked for vs. what HeatGuard adds on top */

export interface Feature { title: string; desc: string; ref?: string }
export interface PageInfo { title: string; intro: string; doc: Feature[]; extra: Feature[] }

export const PAGE_INFO: Record<string, PageInfo> = {
  '/wm': {
    title: 'Command Center',
    intro: 'One screen for the control room: site conditions, journey decisions and the storm timeline.',
    doc: [
      { title: 'Real-time site conditions', desc: 'Visibility, dust, wind/gusts, worst TWL and station health in one view.', ref: 'R1 · R3' },
      { title: 'Visibility-based journey control', desc: 'GO / CAUTION / STOP per route; teams cannot move when visibility ahead is below 10 m.', ref: '§4 · D8' },
      { title: 'Early warning & forecasting', desc: 'Timeline shows how wind, dust and visibility develop over the next hours.', ref: 'R3' },
      { title: 'H2S muster guidance', desc: 'Wind-based upwind / crosswind / downwind status for every muster point.', ref: 'R5' },
    ],
    extra: [
      { title: '3D digital twin', desc: 'Interactive plant model with gates, live traffic, stations, CCTV poles and an approaching dust wall.' },
      { title: 'Cinematic intro', desc: 'UAE → Abu Dhabi → Al Dhafra fly-in that lands on the site.' },
      { title: 'Regional dust map', desc: 'Dust field, storm front and wind arrows across the region.' },
      { title: 'Route camera pop-ups', desc: 'Click any journey to see its camera, visibility and when it clears.' },
      { title: 'Voice AI assistant', desc: 'Ask by voice in English or Arabic; answers are spoken back.' },
    ],
  },
  '/wm/journeys': {
    title: 'Journeys & CCTV',
    intro: 'Decide whether teams may leave or enter site, with live road and field cameras.',
    doc: [
      { title: 'Fog & dust journey rule', desc: 'Stop limit (10 m) and GO limit (200 m) applied to every route from station and camera visibility.', ref: '§4 · D8' },
      { title: 'Vehicle safety controls', desc: 'CAUTION = convoy, lights, ≤ 20 km/h; STOP = no vehicle movement.', ref: 'D8' },
      { title: 'Emergency signage support', desc: 'Route status feeds PAGA messages and gate/barrier requests.', ref: 'R4 · R5' },
    ],
    extra: [
      { title: 'CCTV wall', desc: 'Eight road and field cameras with visibility overlays; click to enlarge with a visibility trend.' },
      { title: 'Departure request + checklist', desc: 'Pre-trip checklist, blocked automatically on STOP, convoy required on CAUTION.' },
      { title: '“Clears in” estimate', desc: 'Forecast of when each route returns to GO.' },
      { title: 'Journey log', desc: 'Every departure request is recorded for the shift handover.' },
    ],
  },
  '/wm/stations': {
    title: 'Weather Stations',
    intro: 'The station network, what each station measures, and where the gaps are.',
    doc: [
      { title: '13-station network', desc: '4 × Vaisala (main plant) and 9 × Muir Matheson (well pads), all read through the DCS.', ref: 'R1' },
      { title: 'Sensor coverage & data gaps', desc: 'Which parameters are measured where, and the instruments needed to close gaps.', ref: 'R1 · D3' },
      { title: 'Data from the control system', desc: 'All station values read from the Experion R530 DCS over Modbus TCP, as ADNOC prefers.', ref: 'R1 · D3' },
    ],
    extra: [
      { title: 'Station map with road network', desc: 'Stations coloured by condition, routes coloured by journey decision.' },
      { title: 'Offline detection', desc: 'Stale stations are flagged and excluded from decisions automatically.' },
      { title: 'Live readings table', desc: 'Every station at the selected time: Ta, RH, wind, visibility, dust, TWL.' },
    ],
  },
  '/wm/twl': {
    title: 'Heat Stress (TWL)',
    intro: 'Thermal Work Limit per station with zone-based work/rest, hydration and controls.',
    doc: [
      { title: 'TWL calculation', desc: 'Heat-balance TWL from dry bulb, humidity, wind, globe temperature and pressure.', ref: 'R2 · D5' },
      { title: 'Zones & alerting logic', desc: 'Unrestricted / Acclimatisation / Buffer / Withdrawal thresholds trigger alerts.', ref: 'D5' },
      { title: 'Configurable controls', desc: 'Work/rest, hydration and controls editable to match approved procedures.', ref: 'R2' },
      { title: 'Field TWL beacons', desc: 'An Ex-rated beacon at each station shows the zone colour to people in the field.', ref: 'R2' },
    ],
    extra: [
      { title: 'Globe estimation', desc: 'Where no black-globe sensor exists, globe temperature is estimated from modelled solar radiation, dust and wind (marked “est.”).' },
      { title: 'Heatwave view', desc: 'Summer conditions to review zones and controls ahead of the season.' },
      { title: 'AI heat briefing', desc: 'One click for the controls supervisors must apply now.' },
    ],
  },
  '/wm/forecast': {
    title: 'Predictive & AI',
    intro: 'Forecast-driven risk windows and early signals, plus history replay.',
    doc: [
      { title: 'Predictive analytics', desc: 'Visibility, dust, gusts and TWL forecast across all stations; site-based forecasting when there is no external route.', ref: 'R3 · D6' },
      { title: 'Risk windows', desc: 'Automatically detected periods of STOP, convoy rules and crane limits.', ref: 'R3' },
      { title: 'Model card', desc: 'Inputs, method, limitations and validation approach.', ref: 'D6' },
    ],
    extra: [
      { title: 'Emerging risk signals', desc: 'Rate-of-change detection catches rapid visibility drops and gust fronts early.' },
      { title: '7-day event replay', desc: 'Review recent conditions to validate decisions and train crews.' },
      { title: 'AI explanations', desc: 'Ask why a window was flagged and what to do about it.' },
    ],
  },
  '/wm/alerts': {
    title: 'Alerts & PAGA',
    intro: 'Active alerts, NCM warnings, PAGA announcements and access actions, by operator approval or the approved cause & effect.',
    doc: [
      { title: 'PAGA announcements', desc: 'EN/HI/AR messages by zone via the PAGA interface (dry contacts or network, TBC); operator approval, or automatic per the HSE-approved cause & effect.', ref: 'R4' },
      { title: 'Access-control actions', desc: 'Barrier and zone-restriction actions; automatic blocking per approved C&E row, with operator release at any time.', ref: 'R5' },
      { title: 'NCM weather warnings', desc: 'Heavy-rain and high-wind warnings from the National Center of Meteorology, with PAGA messages.', ref: 'R3 · R4' },
      { title: 'Alert management', desc: 'Critical / warning alerts with acknowledgement.', ref: 'R3 · R6' },
    ],
    extra: [
      { title: 'Auto-drafted messages', desc: 'Suggested announcements generated from the active alerts.' },
      { title: 'Voice preview', desc: 'Hear the English and Arabic announcement before broadcasting.' },
      { title: 'Audit trail', desc: 'Who approved what and when, ready for export.' },
    ],
  },
  '/wm/integrations': {
    title: 'Integrations',
    intro: 'How the solution connects to field instruments and plant systems inside the OT boundary.',
    doc: [
      { title: 'Solution architecture', desc: 'Field → edge → comms → integration → analytics → UI.', ref: 'D1' },
      { title: 'Integration matrix', desc: 'DCS Experion R530, Tyco ACE 100 PAGA, EBI R600 access control, Honeywell DVM CCTV, stations.', ref: 'D4 · R6' },
      { title: 'OT security approach', desc: 'On-premises by default with no external route; outside data only through ADNOC-accepted methods.', ref: 'D7' },
      { title: 'Station data from the DCS', desc: 'Vaisala (Modbus TCP) and Muir Matheson (analogue) values are both read from Experion R530.', ref: 'R1' },
    ],
    extra: [
      { title: 'Connector health', desc: 'Polling status and latency per interface.' },
      { title: 'Fail-safe edge logic', desc: 'Local alarms keep working if upstream links drop.' },
    ],
  },
  '/wm/reports': {
    title: 'Reports',
    intro: 'Shift handover and the proposal pack (D1–D12).',
    doc: [
      { title: 'Deliverables coverage', desc: 'Where each requested deliverable D1–D12 is addressed.', ref: 'D1–D12' },
      { title: 'Preliminary BOQ', desc: 'Field, edge, integration and software items with quantities.', ref: 'D9' },
      { title: 'Phases, assumptions, survey items', desc: 'Methodology, exclusions and items needing site approval.', ref: 'D10–D12' },
    ],
    extra: [
      { title: 'Shift handover report', desc: 'Conditions, journeys, alerts and the next 12 h; print or CSV.' },
      { title: 'AI summary', desc: 'Plain-language handover written by the assistant.' },
    ],
  },
  '/wm/settings': {
    title: 'Settings',
    intro: 'Decision limits, automatic actions, camera streams and the AI voice.',
    doc: [
      { title: 'Cause & effect matrix', desc: 'Approval or automatic mode per row for PAGA and barrier actions, enabled with the HSE-approved C&E reference.', ref: 'R4 · R5' },
      { title: 'Configurable thresholds', desc: 'Journey visibility limits, crane gust limits and dust levels.', ref: '§4 · R3' },
      { title: 'CCTV stream sources', desc: 'HLS / MP4 / YouTube / Vimeo per camera; plant cameras through Honeywell DVM.', ref: '§4' },
    ],
    extra: [
      { title: 'Instant re-evaluation', desc: 'Changing a limit updates journeys, alerts, PAGA and the AI immediately.' },
      { title: 'Voice selection', desc: 'Choose the voice used for AI replies and PAGA previews.' },
    ],
  },
}

export function pageInfoFor(pathname: string): PageInfo | undefined {
  // on wm.heatguard.ae the browser path has no /wm prefix
  const clean = pathname.replace(/\/$/, '') || '/'
  const p = clean === '/' ? '/wm' : clean.startsWith('/wm') ? clean : `/wm${clean}`
  return PAGE_INFO[p] ?? PAGE_INFO[Object.keys(PAGE_INFO).filter(k => k !== '/wm' && p.startsWith(k))[0] ?? '']
}
