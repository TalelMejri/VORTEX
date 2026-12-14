import { useTranslation } from 'react-i18next'
import { cn } from '@/lib/cn'
import { LANGUAGES } from '@/lib/i18n'
import { usePrefs } from '@/stores/prefs'

/** Language choice on the public pages: short codes in the header, full names in the footer. */
export function LanguageSwitch({ long = false, className }: { long?: boolean; className?: string }) {
  const { t, i18n } = useTranslation()
  const setLanguage = usePrefs((s) => s.setLanguage)
  return (
    <div role="group" aria-label={t('language.label')} className={cn('flex items-center', long ? 'gap-4' : 'gap-1 sm:gap-2', className)}>
      {LANGUAGES.map((l) => (
        <button
          key={l.code}
          type="button"
          lang={l.code}
          aria-pressed={i18n.language === l.code}
          onClick={() => setLanguage(l.code)}
          className={cn('min-h-8 min-w-8 border-b-2 px-1 text-xs font-semibold', i18n.language === l.code ? 'border-brand text-ink' : 'border-transparent text-ink-3 hover:text-ink')}
        >
          {long ? l.label : l.code === 'ar' ? 'عربي' : l.code.toUpperCase()}
        </button>
      ))}
    </div>
  )
}
