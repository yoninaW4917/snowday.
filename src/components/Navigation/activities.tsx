import type { ReactNode } from 'react'
import type { Activity } from '@/state/store'

export const ACTIVITY_INFO: Record<Activity, { short: string; title: string; icon: ReactNode }> = {
  snowman: {
    short: 'Snowman',
    title: 'Build a snowman',
    icon: (<><circle cx="12" cy="16.4" r="5.2" /><circle cx="12" cy="7.8" r="3.5" /><path d="M8.6 4.900h6.800M9.8 4.700V2h4.400v2.7" /><path d="M12 8.400l3 .7" /></>),
  },
  snowball: {
    short: 'Snowballs',
    title: 'Snowball fight',
    icon: (<><circle cx="15.5" cy="8.5" r="5" /><path d="M9.5 13.5 4 19M12.5 16 9 19.500M7.5 10.5 4 14" /></>),
  },
  angel: {
    short: 'Snow angel',
    title: 'Make a snow angel',
    icon: (<><circle cx="12" cy="6.4" r="2.6" /><path d="M12 9.500v6M12 11C8.5 8 5 7.5 3 9c.5 4 4 6.5 9 5.500M12 11c3.5-3 7-3.5 9-2-.5 4-4 6.5-9 5.500M9.5 15 7 21h10l-2.5-6" /></>),
  },
  weather: {
    short: 'Snowstorm',
    title: 'Create a snowstorm',
    icon: (<><path d="M3 9h11a3 3 0 1 0-3-3M3 13h15.500a2.8 2.8 0 1 1-2.8 2.8" /><path d="M5 17.500h.01M9 17.500h.01M7 20.500h.01M11.5 20.500h.01" strokeWidth="2.4" /></>),
  },
  globe: {
    short: 'Snow globe',
    title: 'Explore the snow globe',
    icon: (<><circle cx="12" cy="10" r="7.5" /><path d="M6.5 17.500h11l1.5 4H5zM7.5 13.500h9M9.5 13.500V10l2.5-2.2 2.5 2.200v3.5" /></>),
  },
}

export const Icon = ({ children }: { children: ReactNode }) => (
  <svg viewBox="0 0 24 24" className="icon" aria-hidden>{children}</svg>
)
