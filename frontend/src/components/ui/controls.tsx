import * as SwitchPrimitive from '@radix-ui/react-switch'
import * as TabsPrimitive from '@radix-ui/react-tabs'
import { useDirection } from '@radix-ui/react-direction'
import { Search, X } from 'lucide-react'
import type { ComponentProps, ReactNode } from 'react'
import { useTranslation } from 'react-i18next'
import { cn } from '@/lib/cn'

export function SearchInput({ value, onChange, placeholder, className, ...props }: Omit<ComponentProps<'input'>, 'onChange' | 'value'> & { value: string; onChange: (v: string) => void }) {
  const { t } = useTranslation()
  return (
    <div className={cn('relative min-w-0', className)}>
      <Search className="pointer-events-none absolute start-3 top-1/2 size-4 -translate-y-1/2 text-ink-3" aria-hidden />
      <input
        type="search"
        value={value}
        onChange={(e) => onChange(e.target.value)}
        placeholder={placeholder}
        aria-label={placeholder}
        className="h-9 w-full rounded-md border border-line-strong bg-surface ps-9 pe-8 text-body text-ink placeholder:text-ink-3 [&::-webkit-search-cancel-button]:hidden"
        {...props}
      />
      {value && (
        <button type="button" onClick={() => onChange('')} aria-label={t('common.clear')} className="absolute end-2 top-1/2 -translate-y-1/2 rounded-sm p-0.5 text-ink-3 hover:text-ink">
          <X className="size-3.5" />
        </button>
      )}
    </div>
  )
}

export function Switch({ checked, onChange, label }: { checked: boolean; onChange: (v: boolean) => void; label: string }) {
  return (
    <SwitchPrimitive.Root
      checked={checked}
      onCheckedChange={onChange}
      aria-label={label}
      dir={useDirection()}
      className="relative h-5 w-9 shrink-0 cursor-pointer rounded-full border border-line-strong bg-surface-3 transition-colors data-[state=checked]:border-brand data-[state=checked]:bg-brand"
    >
      <SwitchPrimitive.Thumb className="block size-3.5 translate-x-0.5 rounded-full bg-white shadow transition-transform data-[state=checked]:translate-x-[18px] rtl:-translate-x-0.5 rtl:data-[state=checked]:-translate-x-[18px]" />
    </SwitchPrimitive.Root>
  )
}

export const Tabs = (props: ComponentProps<typeof TabsPrimitive.Root>) => <TabsPrimitive.Root dir={useDirection()} {...props} />
export const TabsList = ({ className, ...props }: ComponentProps<typeof TabsPrimitive.List>) => (
  <TabsPrimitive.List className={cn('flex gap-1 overflow-x-auto border-b border-line', className)} {...props} />
)
export const TabsTrigger = ({ className, ...props }: ComponentProps<typeof TabsPrimitive.Trigger>) => (
  <TabsPrimitive.Trigger
    className={cn('-mb-px shrink-0 cursor-pointer border-b-2 focus-visible:!-outline-offset-2 border-transparent px-3 py-2.5 text-body font-medium text-ink-3 hover:text-ink data-[state=active]:border-brand data-[state=active]:text-ink', className)}
    {...props}
  />
)
export const TabsContent = ({ className, ...props }: ComponentProps<typeof TabsPrimitive.Content>) => (
  <TabsPrimitive.Content className={cn('pt-4', className)} {...props} />
)

/** Segmented control. A radio group, so arrow keys and screen readers work natively. */
export function Segmented<T extends string>({
  value,
  onChange,
  options,
  label,
  size = 'md',
  className,
}: {
  value: T
  onChange: (value: T) => void
  options: { value: T; label: ReactNode; title?: string }[]
  label: string
  size?: 'sm' | 'md'
  className?: string
}) {
  return (
    <div role="radiogroup" aria-label={label} className={cn('inline-flex rounded-md border border-line-strong bg-surface-2 p-0.5', className)}>
      {options.map((o, i) => (
        <button
          key={o.value}
          type="button"
          role="radio"
          aria-checked={value === o.value}
          title={o.title}
          tabIndex={value === o.value ? 0 : -1}
          onClick={() => onChange(o.value)}
          onKeyDown={(e) => {
            const rtl = document.documentElement.dir === 'rtl'
            const step = e.key === 'ArrowRight' ? (rtl ? -1 : 1) : e.key === 'ArrowLeft' ? (rtl ? 1 : -1) : 0
            if (!step) return
            e.preventDefault()
            const next = (i + step + options.length) % options.length
            onChange(options[next].value)
            ;(e.currentTarget.parentElement?.children[next] as HTMLElement | undefined)?.focus()
          }}
          className={cn(
            'rounded-sm font-medium whitespace-nowrap transition-colors',
            size === 'sm' ? 'px-2 py-1 text-2xs' : 'px-3 py-1.5 text-xs',
            value === o.value ? 'bg-brand text-[#1a0d00]' : 'text-ink-2 hover:text-ink',
          )}
        >
          {o.label}
        </button>
      ))}
    </div>
  )
}

export const Skeleton = ({ className }: { className?: string }) => <div className={cn('animate-pulse rounded-md bg-surface-3', className)} aria-hidden />
