import type { Metadata } from 'next'
import { WmAppFrame } from '@/components/wm/app-frame'

export const metadata: Metadata = {
  title: { default: 'Command Center', template: '%s | Heatguard Weather Monitoring' },
  description: 'Weather stations, TWL heat stress, PAGA and access-control integration for desert plant operations.',
}

/** Proposed scope (ADNOC's answers and clarifications), served at /wm and wm.heatguard.ae */
export default function WmAppLayout({ children }: { children: React.ReactNode }) {
  return <WmAppFrame edition="scope">{children}</WmAppFrame>
}
