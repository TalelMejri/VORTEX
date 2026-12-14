import * as Dialog from '@radix-ui/react-dialog'
import { X } from 'lucide-react'
import type { ReactNode } from 'react'
import { useTranslation } from 'react-i18next'
import { cn } from '@/lib/cn'

const overlay = 'fixed inset-0 z-40 bg-[#05080f]/55 data-[state=open]:animate-[fade_0.2s_ease]'

/** Side drawer anchored to the inline end (or start), mirrored automatically in Arabic. */
export function Sheet({
  open,
  onOpenChange,
  title,
  description,
  children,
  side = 'end',
  className,
}: {
  open: boolean
  onOpenChange: (open: boolean) => void
  title: string
  description?: string
  children: ReactNode
  side?: 'start' | 'end'
  className?: string
}) {
  const { t } = useTranslation()
  return (
    <Dialog.Root open={open} onOpenChange={onOpenChange}>
      <Dialog.Portal>
        <Dialog.Overlay className={overlay} />
        <Dialog.Content
          {...(description ? {} : { 'aria-describedby': undefined })}
          className={cn(
            'fixed inset-y-0 z-50 flex w-[min(100vw,460px)] flex-col border-line-strong bg-surface text-ink shadow-pop',
            side === 'end' ? 'end-0 border-s data-[state=open]:animate-[sheet-end_0.25s_ease]' : 'start-0 border-e data-[state=open]:animate-[sheet-start_0.25s_ease]',
            className,
          )}
        >
          <header className="flex items-start justify-between gap-3 border-b border-line px-5 py-4">
            <div className="min-w-0">
              <Dialog.Title className="truncate font-display text-base font-semibold">{title}</Dialog.Title>
              {description && <Dialog.Description className="text-xs text-ink-3">{description}</Dialog.Description>}
            </div>
            <Dialog.Close className="rounded-sm p-1 text-ink-3 hover:bg-surface-3 hover:text-ink" aria-label={t('common.close')}>
              <X className="size-4" />
            </Dialog.Close>
          </header>
          <div className="min-h-0 flex-1 overflow-y-auto">{children}</div>
        </Dialog.Content>
      </Dialog.Portal>
    </Dialog.Root>
  )
}

export function Modal({
  open,
  onOpenChange,
  title,
  children,
  className,
}: {
  open: boolean
  onOpenChange: (open: boolean) => void
  title: string
  children: ReactNode
  className?: string
}) {
  const { t } = useTranslation()
  return (
    <Dialog.Root open={open} onOpenChange={onOpenChange}>
      <Dialog.Portal>
        <Dialog.Overlay className={overlay} />
        <Dialog.Content
          aria-describedby={undefined}
          className={cn('fixed inset-x-3 top-[8vh] z-50 mx-auto flex max-h-[84vh] max-w-3xl flex-col rounded-lg border border-line-strong bg-surface text-ink shadow-pop', className)}
        >
          <header className="flex items-center justify-between gap-3 border-b border-line px-5 py-3.5">
            <Dialog.Title className="font-display text-base font-semibold">{title}</Dialog.Title>
            <Dialog.Close className="rounded-sm p-1 text-ink-3 hover:bg-surface-3 hover:text-ink" aria-label={t('common.close')}>
              <X className="size-4" />
            </Dialog.Close>
          </header>
          <div className="min-h-0 overflow-y-auto p-5">{children}</div>
        </Dialog.Content>
      </Dialog.Portal>
    </Dialog.Root>
  )
}
