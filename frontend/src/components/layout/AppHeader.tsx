import { Building2, ChevronsUpDown, Download, LogOut, Menu as MenuIcon, Search, Settings } from 'lucide-react'
import { useTranslation } from 'react-i18next'
import { useNavigate } from 'react-router'
import { toast } from 'sonner'
import { LanguageSwitcher, ThemeToggle } from '@/components/shared/Switchers'
import { Button } from '@/components/ui/button'
import { Menu, MenuContent, MenuItem, MenuLabel, MenuRadioGroup, MenuRadioItem, MenuSeparator, MenuTrigger, Tooltip } from '@/components/ui/menu'
import { useApp } from '@/stores/app'
import { WORKSPACES, usePrefs, type Workspace } from '@/stores/prefs'
import { useSession } from '@/stores/session'
import { Notifications } from './Notifications'

export function AppHeader() {
  const { t, i18n } = useTranslation()
  const navigate = useNavigate()
  const signOut = useSession((s) => s.signOut)
  const openCommand = useApp((s) => s.setCommandOpen)
  const openNav = useApp((s) => s.setMobileNavOpen)
  const installPrompt = useApp((s) => s.installPrompt)
  const install = useApp((s) => s.install)
  const workspace = usePrefs((s) => s.workspace)
  const setWorkspace = usePrefs((s) => s.setWorkspace)
  const dir = i18n.language === 'ar' ? 'rtl' : 'ltr'

  return (
    <header className="sticky top-0 z-20 flex h-16 items-center gap-1.5 border-b border-line bg-surface/92 px-3 backdrop-blur sm:gap-2 sm:px-5">
      <Button variant="ghost" size="icon" className="md:hidden" aria-label={t('nav.open')} onClick={() => openNav(true)}>
        <MenuIcon />
      </Button>

      <button
        type="button"
        onClick={() => openCommand(true)}
        className="flex h-9 min-w-9 items-center gap-2.5 rounded-md border border-line-strong bg-surface-2 px-2.5 text-body text-ink-3 hover:border-brand/60 sm:w-64 lg:w-80"
        aria-label={t('search.title')}
      >
        <Search className="size-4 shrink-0" aria-hidden />
        <span className="hidden flex-1 truncate text-start sm:block">{t('search.placeholder')}</span>
        <kbd className="hidden rounded-sm border border-line px-1.5 py-0.5 font-mono text-2xs lg:block">{/Mac|iPhone|iPad/.test(navigator.userAgent) ? '⌘ K' : 'Ctrl K'}</kbd>
      </button>

      <div className="ms-auto flex items-center gap-0.5 sm:gap-1.5">
        <Tooltip content={t('source.tooltip')} side="bottom">
          <button
            type="button"
            onClick={() => void navigate('/settings')}
            className="flex h-7 items-center gap-1.5 rounded-sm border border-brand/50 bg-brand-soft px-2 text-2xs font-semibold text-brand-ink"
          >
            <span className="size-1.5 rounded-full bg-brand" aria-hidden />
            <span className="max-sm:sr-only">{t('source.badge')}</span>
          </button>
        </Tooltip>

        <Menu dir={dir}>
          <MenuTrigger asChild>
            <Button variant="ghost" className="hidden xl:inline-flex" aria-label={t('workspace.label')}>
              <Building2 />
              <span className="max-w-40 truncate">{t(`workspace.${workspace}`)}</span>
              <ChevronsUpDown className="!size-3.5 text-ink-3" />
            </Button>
          </MenuTrigger>
          <MenuContent>
            <MenuLabel>{t('workspace.label')}</MenuLabel>
            <MenuRadioGroup
              value={workspace}
              onValueChange={(v) => {
                setWorkspace(v as Workspace)
                toast(t('workspace.changed', { name: t(`workspace.${v}`) }), { description: t(`workspace.effect.${v}`) })
              }}
            >
              {WORKSPACES.map((w) => (
                <MenuRadioItem key={w} value={w}>
                  {t(`workspace.${w}`)}
                </MenuRadioItem>
              ))}
            </MenuRadioGroup>
          </MenuContent>
        </Menu>

        <Notifications />
        <LanguageSwitcher />
        <ThemeToggle />

        <Menu dir={dir}>
          <MenuTrigger asChild>
            <button type="button" aria-label={t('profile.label')} className="ms-1 grid size-8 place-items-center rounded-md bg-surface-3 text-2xs font-bold text-ink ring-1 ring-line-strong">
              TM
            </button>
          </MenuTrigger>
          <MenuContent className="w-60">
            <div className="px-2.5 py-2">
              <p className="text-body font-semibold">{t('profile.name')}</p>
              <p className="text-xs text-ink-3">{t('profile.role')}</p>
            </div>
            <MenuSeparator />
            <MenuItem onSelect={() => void navigate('/settings')}>
              <Settings />
              {t('nav.settings')}
            </MenuItem>
            {installPrompt && (
              <MenuItem onSelect={() => void install()}>
                <Download />
                {t('pwa.install')}
              </MenuItem>
            )}
            <MenuItem onSelect={signOut}>
              <LogOut className="rtl:-scale-x-100" />
              {t('profile.signOut')}
            </MenuItem>
          </MenuContent>
        </Menu>
      </div>
    </header>
  )
}
