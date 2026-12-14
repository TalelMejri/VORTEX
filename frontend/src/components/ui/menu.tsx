/** Dropdown menu, popover, tooltip and select: Radix primitives in the VORTEX skin. */
import * as Dropdown from '@radix-ui/react-dropdown-menu'
import * as PopoverPrimitive from '@radix-ui/react-popover'
import * as SelectPrimitive from '@radix-ui/react-select'
import * as TooltipPrimitive from '@radix-ui/react-tooltip'
import { Check, ChevronDown } from 'lucide-react'
import type { ComponentProps, ReactNode } from 'react'
import { cn } from '@/lib/cn'

const surface = 'z-50 rounded-md border border-line-strong bg-surface text-ink shadow-pop'
const item =
  'relative flex cursor-pointer items-center gap-2 rounded-sm px-2.5 py-1.5 text-body outline-none select-none data-[highlighted]:bg-surface-3 data-[disabled]:opacity-50 [&_svg]:size-4 [&_svg]:text-ink-3'

export const Menu = Dropdown.Root
export const MenuTrigger = Dropdown.Trigger
export const MenuContent = ({ className, children, ...props }: ComponentProps<typeof Dropdown.Content>) => (
  <Dropdown.Portal>
    <Dropdown.Content sideOffset={6} align="end" className={cn(surface, 'min-w-48 p-1', className)} {...props}>
      {children}
    </Dropdown.Content>
  </Dropdown.Portal>
)
export const MenuItem = ({ className, ...props }: ComponentProps<typeof Dropdown.Item>) => <Dropdown.Item className={cn(item, className)} {...props} />
export const MenuLabel = ({ className, ...props }: ComponentProps<typeof Dropdown.Label>) => (
  <Dropdown.Label className={cn('eyebrow px-2.5 pt-2 pb-1', className)} {...props} />
)
export const MenuSeparator = () => <Dropdown.Separator className="my-1 h-px bg-line" />
export const MenuRadioGroup = Dropdown.RadioGroup
export const MenuRadioItem = ({ children, className, ...props }: ComponentProps<typeof Dropdown.RadioItem>) => (
  <Dropdown.RadioItem className={cn(item, 'justify-between gap-4', className)} {...props}>
    <span>{children}</span>
    <Dropdown.ItemIndicator>
      <Check className="!text-brand" />
    </Dropdown.ItemIndicator>
  </Dropdown.RadioItem>
)

export const Popover = PopoverPrimitive.Root
export const PopoverTrigger = PopoverPrimitive.Trigger
export const PopoverContent = ({ className, ...props }: ComponentProps<typeof PopoverPrimitive.Content>) => (
  <PopoverPrimitive.Portal>
    <PopoverPrimitive.Content sideOffset={6} align="end" collisionPadding={12} className={cn(surface, 'w-80 p-3', className)} {...props} />
  </PopoverPrimitive.Portal>
)

export const TooltipProvider = TooltipPrimitive.Provider
export function Tooltip({ content, children, side = 'top' }: { content: ReactNode; children: ReactNode; side?: 'top' | 'bottom' | 'left' | 'right' }) {
  return (
    <TooltipPrimitive.Root>
      <TooltipPrimitive.Trigger asChild>{children}</TooltipPrimitive.Trigger>
      <TooltipPrimitive.Portal>
        <TooltipPrimitive.Content side={side} sideOffset={6} collisionPadding={8} className="z-[60] max-w-64 rounded-sm bg-[#0c111c] px-2.5 py-1.5 text-xs leading-snug text-white shadow-pop dark:border dark:border-line-strong">
          {content}
        </TooltipPrimitive.Content>
      </TooltipPrimitive.Portal>
    </TooltipPrimitive.Root>
  )
}

export interface Option<T extends string = string> {
  value: T
  label: string
}

export function Select<T extends string>({
  value,
  onChange,
  options,
  label,
  className,
}: {
  value: T
  onChange: (value: T) => void
  options: Option<T>[]
  label: string
  className?: string
}) {
  return (
    <SelectPrimitive.Root value={value} onValueChange={(v) => onChange(v as T)}>
      <SelectPrimitive.Trigger
        aria-label={label}
        className={cn('inline-flex h-9 min-w-0 cursor-pointer items-center justify-between gap-2 rounded-md border border-line-strong bg-surface px-3 text-body text-ink hover:bg-surface-3', className)}
      >
        <span className="truncate">
          <SelectPrimitive.Value />
        </span>
        <SelectPrimitive.Icon>
          <ChevronDown className="size-3.5 text-ink-3" />
        </SelectPrimitive.Icon>
      </SelectPrimitive.Trigger>
      <SelectPrimitive.Portal>
        <SelectPrimitive.Content position="popper" sideOffset={4} className={cn(surface, 'max-h-72 min-w-[var(--radix-select-trigger-width)] overflow-hidden')}>
          <SelectPrimitive.Viewport className="p-1">
            {options.map((o) => (
              <SelectPrimitive.Item key={o.value} value={o.value} className={cn(item, 'justify-between gap-4')}>
                <SelectPrimitive.ItemText>{o.label}</SelectPrimitive.ItemText>
                <SelectPrimitive.ItemIndicator>
                  <Check className="!text-brand" />
                </SelectPrimitive.ItemIndicator>
              </SelectPrimitive.Item>
            ))}
          </SelectPrimitive.Viewport>
        </SelectPrimitive.Content>
      </SelectPrimitive.Portal>
    </SelectPrimitive.Root>
  )
}
