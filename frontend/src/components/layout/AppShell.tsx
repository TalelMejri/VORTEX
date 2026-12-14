import { Suspense, useEffect } from 'react'
import { useTranslation } from 'react-i18next'
import { Outlet, ScrollRestoration, useLocation } from 'react-router'
import { useReference } from '@/lib/live'
import { Logo } from '@/components/shared/Logo'
import { ErrorBoundary, PageSkeleton } from '@/components/shared/states'
import { Sheet } from '@/components/ui/sheet'
import { useMediaQuery } from '@/hooks/useMedia'
import { useApp } from '@/stores/app'
import { AppHeader } from './AppHeader'
import { AppSidebar, SidebarNav } from './AppSidebar'
import { CommandPalette } from './CommandPalette'
import { ALL_NAV } from './nav'

function PlaceholderNotice() {
  const { t } = useTranslation()
  const missing = useReference((s) => s.data?.placeholders)
  if (!missing?.length) return null
  return (
    <p role="alert" className="bg-critical-ink px-4 py-1.5 text-center text-xs font-semibold text-bg">
      {t('live.placeholders', { list: missing.join(', ') })}
    </p>
  )
}

export function AppShell() {
  const { t } = useTranslation()
  const compact = !useMediaQuery('(min-width: 1180px)')
  const mobileNav = useApp((s) => s.mobileNavOpen)
  const setMobileNav = useApp((s) => s.setMobileNavOpen)
  const { pathname } = useLocation()
  const section = pathname.split('/')[1] || 'overview'

  const page = ALL_NAV.find((item) => item.to === `/${section}`)
  useEffect(() => {
    document.title = `${page ? t(`nav.${page.key}`) : t('notFound.title')} · VORTEX`
  }, [page, t])

  return (
    <div className="flex min-h-dvh">
      <a href="#main" className="sr-only z-[70] rounded-md bg-brand px-3 py-2 text-sm font-semibold text-[#1a0d00] focus:not-sr-only focus:fixed focus:start-3 focus:top-3">
        {t('nav.skip')}
      </a>
      <AppSidebar compact={compact} />
      <div className="flex min-w-0 flex-1 flex-col">
        <PlaceholderNotice />
        <AppHeader />
        <main id="main" tabIndex={-1} className="mx-auto w-full max-w-[1640px] flex-1 p-3 outline-none sm:p-5">
          <ErrorBoundary key={section}>
            <Suspense fallback={<PageSkeleton />}>
              <Outlet />
            </Suspense>
          </ErrorBoundary>
        </main>
      </div>

      <Sheet open={mobileNav} onOpenChange={setMobileNav} title="VORTEX" side="start" className="w-[min(86vw,300px)] !bg-rail !text-rail-ink [&>header]:sr-only">
        <div className="flex h-full flex-col">
          <div className="flex h-16 shrink-0 items-center border-b border-rail-line px-5">
            <Logo className="text-rail-ink" />
          </div>
          <SidebarNav onNavigate={() => setMobileNav(false)} indicator="drawer-indicator" />
        </div>
      </Sheet>
      <CommandPalette />
      <ScrollRestoration />
    </div>
  )
}
