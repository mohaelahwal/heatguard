'use client'

import { useEffect, useState } from 'react'
import { cached, fetchSiteWeather, type SiteWeather } from './open-meteo'
import { DEFAULT_SITE_ID, SITES } from './sites'

const REFRESH_MS = 15 * 60 * 1000

/** Live conditions for a site. Widgets on the same page share one request. */
export function useSiteWeather(siteId: string = DEFAULT_SITE_ID) {
  const [data,    setData]    = useState<SiteWeather | null>(null)
  const [error,   setError]   = useState<string | null>(null)
  const [loading, setLoading] = useState(true)

  useEffect(() => {
    const site = SITES[siteId] ?? SITES[DEFAULT_SITE_ID]
    let alive = true

    const load = () =>
      cached(`site:${site.id}`, () => fetchSiteWeather(site.lat, site.lng))
        .then(d => { if (alive) { setData(d); setError(null) } })
        .catch(e => { if (alive) setError(e instanceof Error ? e.message : String(e)) })
        .finally(() => { if (alive) setLoading(false) })

    load()
    const timer = setInterval(load, REFRESH_MS)
    return () => { alive = false; clearInterval(timer) }
  }, [siteId])

  return { data, error, loading }
}
