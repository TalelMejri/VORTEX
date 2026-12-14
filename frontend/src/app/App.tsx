import { DirectionProvider } from '@radix-ui/react-direction'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { useTranslation } from 'react-i18next'
import { RouterProvider } from 'react-router/dom'
import { Toaster } from 'sonner'
import { TooltipProvider } from '@/components/ui/menu'
import { usePrefs } from '@/stores/prefs'
import { useSession } from '@/stores/session'
import { router } from './router'

// The server loads one snapshot of the data, so answers never go stale while it runs.
const client = new QueryClient({ defaultOptions: { queries: { staleTime: Infinity, gcTime: Infinity, refetchOnWindowFocus: false, retry: 1, networkMode: 'always' } } })

// Signing out, or an expired session, drops every figure held in memory.
useSession.subscribe((state, previous) => {
  if (previous.signedIn && !state.signedIn) client.clear()
})

export function App() {
  const { i18n } = useTranslation()
  const theme = usePrefs((s) => s.resolvedTheme)
  const dir = i18n.language === 'ar' ? 'rtl' : 'ltr'
  return (
    <DirectionProvider dir={dir}>
      <QueryClientProvider client={client}>
        <TooltipProvider delayDuration={200}>
          <RouterProvider router={router} />
          <Toaster theme={theme} dir={dir} position={dir === 'rtl' ? 'bottom-left' : 'bottom-right'} toastOptions={{ style: { borderRadius: 5, fontFamily: 'inherit' } }} />
        </TooltipProvider>
      </QueryClientProvider>
    </DirectionProvider>
  )
}
