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
      <WmShell email={session?.email ?? null}>{children}</WmShell>
      <AiDock />
    </WmProvider>
  )
}
