import type { Metadata } from 'next'
import { cookies } from 'next/headers'
import { WmProvider } from '@/lib/wm/context'
import { verifySession, WM_COOKIE } from '@/lib/wm/session'
import { WmShell } from '@/components/wm/shell'
import { AiDock } from '@/components/wm/ai-dock'

export const metadata: Metadata = {
  title: { default: 'Command Center', template: '%s | Heatguard Weather Monitoring' },
  description: 'Weather, visibility, TWL and journey safety for desert plant operations.',
}

export default async function WmAppLayout({ children }: { children: React.ReactNode }) {
  const session = await verifySession(cookies().get(WM_COOKIE)?.value)
  return (
    <WmProvider>
      {/* warm up the video CDNs so camera feeds start faster */}
      <link rel="preconnect" href="https://www.youtube-nocookie.com" />
      <link rel="preconnect" href="https://i.ytimg.com" />
      <link rel="preconnect" href="https://player.vimeo.com" />
      <link rel="preconnect" href="https://i.vimeocdn.com" />
      <WmShell email={session?.email ?? null}>{children}</WmShell>
      <AiDock />
    </WmProvider>
  )
}
