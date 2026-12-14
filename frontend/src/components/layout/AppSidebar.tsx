import { motion } from 'framer-motion'
import { PanelLeftClose, PanelLeftOpen } from 'lucide-react'
import { useTranslation } from 'react-i18next'
import { NavLink } from 'react-router'
import { Logo, LogoMark } from '@/components/shared/Logo'
import { Tooltip } from '@/components/ui/menu'
import { cn } from '@/lib/cn'
import { usePrefs } from '@/stores/prefs'
import { NAV_GROUPS, SETTINGS_ITEM } from './nav'

type Item = (typeof NAV_GROUPS)[number]['items'][number] | typeof SETTINGS_ITEM

function NavItem({ item, collapsed, onNavigate, indicator }: { item: Item; collapsed: boolean; onNavigate?: () => void; indicator: string }) {
  const { t, i18n } = useTranslation()
  const label = t(`nav.${item.key}`)
  const link = (
    <NavLink
      to={item.to}
      onClick={onNavigate}
      aria-label={collapsed ? label : undefined}
      className={({ isActive }) =>
        cn(
          'group relative flex h-10 items-center gap-3 rounded-md px-3 text-body font-medium transition-colors',
          collapsed && 'justify-center px-0',
          isActive ? 'bg-rail-2 text-rail-ink' : 'text-rail-ink-2 hover:bg-rail-2/70 hover:text-rail-ink',
        )
      }
    >
      {({ isActive }) => (
        <>
          {isActive && <motion.span layoutId={indicator} className="absolute inset-y-2 start-0 w-[3px] rounded-e-sm bg-brand" transition={{ type: 'spring', stiffness: 500, damping: 40 }} />}
          <item.icon className={cn('size-[18px] shrink-0', isActive && 'text-brand')} aria-hidden />
          {!collapsed && <span className="truncate">{label}</span>}
        </>
      )}
    </NavLink>
  )
  return collapsed ? (
    <Tooltip content={label} side={i18n.language === 'ar' ? 'left' : 'right'}>
      {link}
    </Tooltip>
  ) : (
    link
  )
}

export function SidebarNav({ collapsed = false, onNavigate, indicator }: { collapsed?: boolean; onNavigate?: () => void; indicator: string }) {
  const { t } = useTranslation()
  return (
    <nav aria-label={t('nav.label')} className="flex min-h-0 flex-1 flex-col overflow-y-auto px-3 py-3">
      {NAV_GROUPS.map((group) => (
        <div key={group.key} className="mb-4">
          {collapsed ? <div className="mx-3 mb-2 h-px bg-rail-line" aria-hidden /> : <p className="px-3 pb-1.5 text-2xs font-semibold tracking-[0.14em] text-rail-ink-2 uppercase">{t(`nav.group.${group.key}`)}</p>}
          <ul className="grid gap-0.5">
            {group.items.map((item) => (
              <li key={item.key}>
                <NavItem item={item} collapsed={collapsed} onNavigate={onNavigate} indicator={indicator} />
              </li>
            ))}
          </ul>
        </div>
      ))}
      <div className="mt-auto">
        <NavItem item={SETTINGS_ITEM} collapsed={collapsed} onNavigate={onNavigate} indicator={indicator} />
      </div>
    </nav>
  )
}

export function AppSidebar({ compact }: { compact: boolean }) {
  const { t } = useTranslation()
  const stored = usePrefs((s) => s.sidebarCollapsed)
  const toggle = usePrefs((s) => s.toggleSidebar)
  // On tablet and small laptops the rail is always collapsed to leave room for content.
  const collapsed = compact || stored
  return (
    <motion.aside
      initial={false}
      animate={{ width: collapsed ? 68 : 248 }}
      transition={{ type: 'spring', stiffness: 400, damping: 40 }}
      className="sticky top-0 z-30 hidden h-dvh shrink-0 flex-col overflow-hidden border-e border-rail-line bg-rail text-rail-ink md:flex"
    >
      <NavLink to="/overview" aria-label={t('nav.home')} className={cn('flex h-16 shrink-0 items-center border-b border-rail-line', collapsed ? 'justify-center' : 'px-5')}>
        {collapsed ? <LogoMark className="size-9 text-rail-ink" /> : <Logo className="text-rail-ink" />}
      </NavLink>
      <SidebarNav collapsed={collapsed} indicator="rail-indicator" />
      {!compact && (
        <button
          type="button"
          onClick={toggle}
          aria-expanded={!collapsed}
          className={cn('flex h-12 shrink-0 items-center gap-3 border-t border-rail-line text-xs text-rail-ink-2 hover:text-rail-ink', collapsed ? 'justify-center' : 'px-6')}
        >
          {collapsed ? <PanelLeftOpen className="size-4 rtl:-scale-x-100" aria-hidden /> : <PanelLeftClose className="size-4 rtl:-scale-x-100" aria-hidden />}
          <span className={collapsed ? 'sr-only' : ''}>{collapsed ? t('nav.expand') : t('nav.collapse')}</span>
        </button>
      )}
    </motion.aside>
  )
}
