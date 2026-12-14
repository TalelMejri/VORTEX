import { createBrowserRouter, type RouteObject } from 'react-router'
import { PageSkeleton } from '@/components/shared/states'
import { RequireSession, RootLayout } from './layouts'

const page = <T extends Record<string, React.ComponentType>>(load: () => Promise<T>, name: keyof T) => ({
  lazy: async () => ({ Component: (await load())[name] }),
})

const routes: RouteObject[] = [
  {
    element: <RootLayout />,
    HydrateFallback: PageSkeleton,
    children: [
      { index: true, ...page(() => import('@/features/landing/LandingPage'), 'LandingPage') },
      { path: 'login', ...page(() => import('@/features/auth/LoginPage'), 'LoginPage') },
      {
        element: <RequireSession />,
        children: [
        { path: 'overview', ...page(() => import('@/features/overview/OverviewPage'), 'OverviewPage') },
        { path: 'map/:gov?/:delegation?/:site?', ...page(() => import('@/features/network-map/NetworkMapPage'), 'NetworkMapPage') },
        { path: 'churn', ...page(() => import('@/features/churn/ChurnPage'), 'ChurnPage') },
        { path: 'typology', ...page(() => import('@/features/typology/TypologyPage'), 'TypologyPage') },
        { path: 'qoe', ...page(() => import('@/features/qoe/QoePage'), 'QoePage') },
        { path: 'customers', ...page(() => import('@/features/customer-360/CustomersPage'), 'CustomersPage') },
        { path: 'customers/:id', ...page(() => import('@/features/customer-360/Customer360Page'), 'Customer360Page') },
        { path: 'actions', ...page(() => import('@/features/action-center/ActionCenterPage'), 'ActionCenterPage') },
        { path: 'insights', ...page(() => import('@/features/ai-insights/InsightsPage'), 'InsightsPage') },
        { path: 'settings', ...page(() => import('@/features/settings/SettingsPage'), 'SettingsPage') },
        { path: '*', ...page(() => import('@/features/not-found/NotFoundPage'), 'NotFoundPage') },
        ],
      },
    ],
  },
]

export const router = createBrowserRouter(routes)
