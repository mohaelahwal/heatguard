// Site locations used by the live map and the weather widgets.
export interface Site {
  id: string
  name: string
  lat: number
  lng: number
}

export const SITES: Record<string, Site> = {
  'palm-jebel': { id: 'palm-jebel', name: 'Palm Jebel Ali (CT-452-JBL)', lat: 24.985056, lng: 55.027472 },
  'jabal-ali':  { id: 'jabal-ali',  name: 'Jabal Ali (ET-355-SWT)',       lat: 25.014528, lng: 54.983972 },
}

export const DEFAULT_SITE_ID = 'palm-jebel'
