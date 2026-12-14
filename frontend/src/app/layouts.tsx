import { lazy, Suspense, useState } from 'react'
import { Navigate, Outlet, useLocation } from 'react-router'
import { PwaStatus } from '@/components/layout/PwaStatus'
import { PageSkeleton } from '@/components/shared/states'
import { useSession } from '@/stores/session'

const AppShell = lazy(() => import('@/components/layout/AppShell').then((m) => ({ default: m.AppShell })))

/** Shared by the landing page and the platform, so the app installs and works offline from either. */
export function RootLayout() {
  return (
    <>
      <PwaStatus />
      <Outlet />
    </>
  )
}

/**
 * Guards the platform. A direct visit by someone not signed in goes to the sign-in page, which
 * remembers the page they wanted; signing out from inside the platform returns to the landing page.
 */
export function RequireSession() {
  const signedIn = useSession((s) => s.signedIn)
  const location = useLocation()
  const [arrivedSignedIn] = useState(signedIn)
  if (!signedIn) return arrivedSignedIn ? <Navigate to="/" replace /> : <Navigate to="/login" replace state={{ from: location.pathname }} />
  return (
    <Suspense fallback={<PageSkeleton />}>
      <AppShell />
    </Suspense>
  )
}
