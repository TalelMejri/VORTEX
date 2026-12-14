import { Bell, RadioTower, TrendingDown } from 'lucide-react'
import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import { useNavigate } from 'react-router'
import { Button } from '@/components/ui/button'
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/menu'
import { EmptyState } from '@/components/shared/states'
import { useNotifications } from '@/hooks/queries'
import { useFormat } from '@/hooks/useFormat'
import { useGeoName } from '@/hooks/useGeoName'
import { cn } from '@/lib/cn'
import type { NotificationItem } from '@/services'
import { useWorkflow } from '@/stores/app'

const ICONS = { incident: RadioTower, churn: TrendingDown }
const TONES = { critical: 'var(--critical)', warning: 'var(--warning)', info: 'var(--chart-2)' }

export function Notifications() {
  const { t } = useTranslation()
  const f = useFormat()
  const name = useGeoName()
  const navigate = useNavigate()
  const [open, setOpen] = useState(false)
  const { data = [] } = useNotifications()
  const read = useWorkflow((s) => s.read)
  const markRead = useWorkflow((s) => s.markRead)
  const unread = data.filter((n) => !read.includes(n.id)).length

  const text = (n: NotificationItem) =>
    t(`notification.${n.type}`, {
      ...n.params,
      gov: n.params.gov ? name(String(n.params.gov)) : '',
      severity: n.params.severity ? t(`severity.${n.params.severity}`) : '',
      health: n.params.health != null ? f.score(Number(n.params.health)) : '',
      count: Number(n.params.count ?? 0),
    })

  return (
    <Popover open={open} onOpenChange={setOpen}>
      <PopoverTrigger asChild>
        <Button variant="ghost" size="icon" className="relative" aria-label={t('notification.label', { count: unread })}>
          <Bell />
          {unread > 0 && (
            <span className="absolute end-0.5 top-0.5 grid h-4 min-w-4 place-items-center rounded-full bg-brand px-1 text-2xs font-bold text-[#1a0d00]" aria-hidden>
              {f.int(unread)}
            </span>
          )}
        </Button>
      </PopoverTrigger>
      <PopoverContent className="w-[min(92vw,360px)] p-0">
        <div className="flex items-center justify-between gap-2 border-b border-line px-3 py-2.5">
          <p className="text-sm font-semibold">{t('notification.title')}</p>
          <Button variant="link" size="sm" className="h-auto px-0" disabled={!unread} onClick={() => markRead(data.map((n) => n.id))}>
            {t('notification.markAll')}
          </Button>
        </div>
        {data.length === 0 ? (
          <EmptyState />
        ) : (
          <ul className="max-h-[60vh] overflow-y-auto">
            {data.map((n) => {
              const Icon = ICONS[n.type]
              const isUnread = !read.includes(n.id)
              return (
                <li key={n.id} className="border-b border-line last:border-0">
                  <button
                    type="button"
                    className={cn('flex w-full items-start gap-3 px-3 py-2.5 text-start hover:bg-surface-2', isUnread && 'bg-surface-2/60')}
                    onClick={() => {
                      markRead([n.id])
                      setOpen(false)
                      void navigate(n.href)
                    }}
                  >
                    <Icon className="mt-0.5 size-4 shrink-0" style={{ color: TONES[n.tone] }} aria-hidden />
                    <span className="min-w-0 flex-1">
                      <span className="block text-xs leading-snug">{text(n)}</span>
                      <span className="text-2xs text-ink-3">{f.ago(n.at)}</span>
                    </span>
                    {isUnread && <span className="mt-1.5 size-2 shrink-0 rounded-full bg-brand" aria-label={t('notification.unread')} />}
                  </button>
                </li>
              )
            })}
          </ul>
        )}
      </PopoverContent>
    </Popover>
  )
}
