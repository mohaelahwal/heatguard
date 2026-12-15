import type { Metadata } from 'next'
import { WmAppFrame } from '@/components/wm/app-frame'

export const metadata: Metadata = {
  title: { default: 'Command Center · Full platform', template: '%s · Full platform | Heatguard Weather Monitoring' },
  description: 'Heatguard Weather Monitoring with every module: weather, heat stress, journeys, dust storms, warnings and safety systems.',
}

/** Full platform (every module), served at /wm/full and wm.heatguard.ae/full */
export default function WmFullLayout({ children }: { children: React.ReactNode }) {
  return <WmAppFrame edition="full">{children}</WmAppFrame>
}
