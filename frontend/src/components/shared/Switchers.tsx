import { Languages, Moon, Sun } from 'lucide-react'
import { useTranslation } from 'react-i18next'
import { Button } from '@/components/ui/button'
import { Menu, MenuContent, MenuRadioGroup, MenuRadioItem, MenuTrigger, Tooltip } from '@/components/ui/menu'
import { LANGUAGES, type Language } from '@/lib/i18n'
import { usePrefs } from '@/stores/prefs'

export function ThemeToggle() {
  const { t } = useTranslation()
  const theme = usePrefs((s) => s.resolvedTheme)
  const setTheme = usePrefs((s) => s.setTheme)
  const label = theme === 'dark' ? t('theme.toLight') : t('theme.toDark')
  return (
    <Tooltip content={label} side="bottom">
      <Button variant="ghost" size="icon" aria-label={label} onClick={() => setTheme(theme === 'dark' ? 'light' : 'dark')}>
        {theme === 'dark' ? <Sun /> : <Moon />}
      </Button>
    </Tooltip>
  )
}

export function LanguageSwitcher() {
  const { t, i18n } = useTranslation()
  const setLanguage = usePrefs((s) => s.setLanguage)
  return (
    <Menu dir={i18n.language === 'ar' ? 'rtl' : 'ltr'}>
      <MenuTrigger asChild>
        <Button variant="ghost" className="px-2" aria-label={t('language.label')}>
          <Languages />
          <span className="text-xs font-semibold uppercase">{i18n.language}</span>
        </Button>
      </MenuTrigger>
      <MenuContent>
        <MenuRadioGroup value={i18n.language} onValueChange={(v) => setLanguage(v as Language)}>
          {LANGUAGES.map((l) => (
            <MenuRadioItem key={l.code} value={l.code} lang={l.code}>
              {l.label}
            </MenuRadioItem>
          ))}
        </MenuRadioGroup>
      </MenuContent>
    </Menu>
  )
}
