/** Service worker registration, update notification and offline banner. */
import { WifiOff } from 'lucide-react'
import { useEffect, useSyncExternalStore } from 'react'
import { useTranslation } from 'react-i18next'
import { toast } from 'sonner'
import { useRegisterSW } from 'virtual:pwa-register/react'
import { useApp } from '@/stores/app'

const subscribe = (notify: () => void) => {
  window.addEventListener('online', notify)
  window.addEventListener('offline', notify)
  return () => {
    window.removeEventListener('online', notify)
    window.removeEventListener('offline', notify)
  }
}

export function PwaStatus() {
  const { t } = useTranslation()
  const online = useSyncExternalStore(subscribe, () => navigator.onLine)
  const installPrompt = useApp((s) => s.installPrompt)
  const install = useApp((s) => s.install)

  useEffect(() => {
    if (!installPrompt || sessionStorage.getItem('vortex-install-offered')) return
    sessionStorage.setItem('vortex-install-offered', '1')
    toast(t('pwa.install'), { description: t('pwa.installHint'), duration: 12_000, action: { label: t('pwa.installAction'), onClick: () => void install() } })
  }, [installPrompt, install, t])

  const {
    needRefresh: [needRefresh],
    offlineReady: [offlineReady],
    updateServiceWorker,
  } = useRegisterSW()

  useEffect(() => {
    if (offlineReady) toast.success(t('pwa.offlineReady'))
  }, [offlineReady, t])

  useEffect(() => {
    if (!needRefresh) return
    toast(t('pwa.updateTitle'), {
      description: t('pwa.updateHint'),
      duration: Infinity,
      action: { label: t('pwa.reload'), onClick: () => void updateServiceWorker(true) },
    })
  }, [needRefresh, updateServiceWorker, t])

  if (online) return null
  return (
    <p role="status" className="flex items-center justify-center gap-2 bg-ink px-4 py-1.5 text-center text-xs font-medium text-bg">
      <WifiOff className="size-3.5 text-brand" aria-hidden />
      {t('pwa.offline')}
    </p>
  )
}
