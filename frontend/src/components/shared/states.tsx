import { AlertTriangle, Inbox } from 'lucide-react'
import { Component, type ReactNode } from 'react'
import { useTranslation, withTranslation, type WithTranslation } from 'react-i18next'
import { Button } from '@/components/ui/button'
import { Skeleton } from '@/components/ui/controls'
import { cn } from '@/lib/cn'

export function EmptyState({ title, hint, action, className }: { title?: string; hint?: string; action?: ReactNode; className?: string }) {
  const { t } = useTranslation()
  return (
    <div className={cn('grid place-items-center gap-2 px-6 py-10 text-center', className)}>
      <Inbox className="size-7 text-ink-3" aria-hidden />
      <p className="font-medium">{title ?? t('states.emptyTitle')}</p>
      <p className="max-w-sm text-xs text-ink-3">{hint ?? t('states.emptyHint')}</p>
      {action}
    </div>
  )
}

export function LoadingState({ className, rows = 3 }: { className?: string; rows?: number }) {
  const { t } = useTranslation()
  return (
    <div role="status" aria-label={t('states.loading')} className={cn('grid gap-3', className)}>
      {Array.from({ length: rows }, (_, i) => (
        <Skeleton key={i} className="h-16" />
      ))}
    </div>
  )
}

/** Shown when a data request fails, instead of a skeleton that would never finish. */
export function LoadError({ onRetry, className }: { onRetry: () => void; className?: string }) {
  const { t } = useTranslation()
  return (
    <div role="alert" className={cn('panel grid place-items-center gap-3 px-6 py-10 text-center', className)}>
      <AlertTriangle className="size-7 text-warning" aria-hidden />
      <p className="font-display text-base font-semibold">{t('states.loadErrorTitle')}</p>
      <p className="max-w-md text-xs text-ink-3">{t('states.loadErrorHint')}</p>
      <Button onClick={onRetry}>{t('states.retry')}</Button>
    </div>
  )
}

export function PageSkeleton() {
  return (
    <div className="grid gap-4">
      <Skeleton className="h-10 w-72" />
      <div className="grid gap-4 md:grid-cols-4">
        {Array.from({ length: 4 }, (_, i) => (
          <Skeleton key={i} className="h-28" />
        ))}
      </div>
      <Skeleton className="h-80" />
    </div>
  )
}

class Boundary extends Component<WithTranslation & { children: ReactNode }, { error: Error | null }> {
  state = { error: null as Error | null }
  static getDerivedStateFromError(error: Error) {
    return { error }
  }
  render() {
    if (!this.state.error) return this.props.children
    const { t } = this.props
    return (
      <div role="alert" className="panel grid place-items-center gap-3 px-6 py-14 text-center">
        <AlertTriangle className="size-8 text-warning" aria-hidden />
        <p className="font-display text-base font-semibold">{t('states.errorTitle')}</p>
        <p className="max-w-md text-xs text-ink-3">{this.state.error.message}</p>
        <Button onClick={() => this.setState({ error: null })}>{t('states.retry')}</Button>
      </div>
    )
  }
}

export const ErrorBoundary = withTranslation()(Boundary)
