import { Gauge, LayoutDashboard, ListChecks, Map, MessageSquareText, MessagesSquare, Settings, TrendingDown, UserRound } from 'lucide-react'

export const NAV_GROUPS = [
  {
    key: 'monitor',
    items: [
      { key: 'overview', to: '/overview', icon: LayoutDashboard },
      { key: 'map', to: '/map', icon: Map },
    ],
  },
  {
    key: 'intelligence',
    items: [
      { key: 'churn', to: '/churn', icon: TrendingDown },
      { key: 'typology', to: '/typology', icon: MessagesSquare },
      { key: 'qoe', to: '/qoe', icon: Gauge },
      { key: 'customers', to: '/customers', icon: UserRound },
    ],
  },
  {
    key: 'act',
    items: [
      { key: 'actions', to: '/actions', icon: ListChecks },
      { key: 'insights', to: '/insights', icon: MessageSquareText },
    ],
  },
] as const

export const SETTINGS_ITEM = { key: 'settings', to: '/settings', icon: Settings } as const

export const ALL_NAV = [...NAV_GROUPS.flatMap((g) => [...g.items]), SETTINGS_ITEM]
