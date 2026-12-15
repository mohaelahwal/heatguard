import { cookies } from 'next/headers'
import { WmProvider } from '@/lib/wm/context'
import { verifySession, WM_COOKIE } from '@/lib/wm/session'
import { WmShell } from '@/components/wm/shell'
import { AiDock } from '@/components/wm/ai-dock'
import { EDITION_FEATURES, type Edition } from '@/lib/wm/config'

/** Shared app frame of both editions: provider, shell and the AI dock */
export async function WmAppFrame({ edition, children }: { edition: Edition; children: React.ReactNode }) {
  const session = await verifySession(cookies().get(WM_COOKIE)?.value)
  return (
    <WmProvider edition={edition}>
      {/* warm up the video CDNs so camera feeds start faster */}
      <link rel="preconnect" href="https://www.youtube-nocookie.com" />
      <link rel="preconnect" href="https://i.ytimg.com" />
      <link rel="preconnect" href="https://player.vimeo.com" />
      <link rel="preconnect" href="https://i.vimeocdn.com" />
      <WmShell email={session?.email ?? null}>{children}</WmShell>
      {EDITION_FEATURES[edition].ai && <AiDock />}
    </WmProvider>
  )
}
