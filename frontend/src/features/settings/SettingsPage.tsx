import { Download, RotateCcw, ShieldCheck } from 'lucide-react'
import { useState, type ReactNode } from 'react'
import { useTranslation } from 'react-i18next'
import { toast } from 'sonner'
import { LogoMark, Wordmark } from '@/components/shared/Logo'
import { PageHeader, Panel } from '@/components/shared/PageHeader'
import { Button } from '@/components/ui/button'
import { Segmented, Switch } from '@/components/ui/controls'
import { Modal } from '@/components/ui/sheet'
import { useChat } from '@/features/ai-insights/chatStore'
import { LANGUAGES, type Language } from '@/lib/i18n'
import { useApp, useWorkflow } from '@/stores/app'
import { usePrefs, type ThemeSetting } from '@/stores/prefs'

const Row = ({ title, hint, children }: { title: string; hint: string; children: ReactNode }) => (
  <div className="flex flex-wrap items-center justify-between gap-3 border-b border-line py-4 first:pt-0 last:border-0 last:pb-0">
    <div className="min-w-0 flex-1 basis-56">
      <p className="text-body font-semibold">{title}</p>
      <p className="text-xs text-ink-3">{hint}</p>
    </div>
    {children}
  </div>
)

export function SettingsPage() {
  const { t, i18n } = useTranslation()
  const { theme, setTheme, setLanguage, reduceMotion, setReduceMotion } = usePrefs()
  const installPrompt = useApp((s) => s.installPrompt)
  const install = useApp((s) => s.install)
  const resetWorkflow = useWorkflow((s) => s.reset)
  const clearChat = useChat((s) => s.clear)
  const [confirm, setConfirm] = useState(false)
  const installed = window.matchMedia('(display-mode: standalone)').matches

  return (
    <div className="grid max-w-3xl gap-4">
      <PageHeader eyebrow={t('settings.eyebrow')} title={t('settings.title')} subtitle={t('settings.subtitle')} />

      <Panel title={t('settings.appearance')}>
        <Row title={t('settings.theme')} hint={t('settings.themeHint')}>
          <Segmented<ThemeSetting> label={t('settings.theme')} value={theme} onChange={setTheme} options={(['dark', 'light', 'system'] as const).map((v) => ({ value: v, label: t(`theme.${v}`) }))} />
        </Row>
        <Row title={t('language.label')} hint={t('settings.languageHint')}>
          <Segmented<Language> label={t('language.label')} value={i18n.language as Language} onChange={setLanguage} options={LANGUAGES.map((l) => ({ value: l.code, label: l.label }))} />
        </Row>
        <Row title={t('settings.motion')} hint={t('settings.motionHint')}>
          <Switch label={t('settings.motion')} checked={reduceMotion} onChange={setReduceMotion} />
        </Row>
      </Panel>

      <Panel title={t('settings.application')}>
        <Row title={t('pwa.install')} hint={installed ? t('pwa.installed') : installPrompt ? t('pwa.installHint') : t('pwa.installUnavailable')}>
          <Button disabled={!installPrompt} onClick={() => void install().then((ok) => ok && toast.success(t('pwa.installed')))}>
            <Download />
            {t('pwa.install')}
          </Button>
        </Row>
        <Row title={t('settings.reset')} hint={t('settings.resetHint')}>
          <Button onClick={() => setConfirm(true)}>
            <RotateCcw />
            {t('settings.resetAction')}
          </Button>
        </Row>
      </Panel>

      <Panel title={t('settings.data')}>
        <div className="flex gap-3">
          <ShieldCheck className="mt-0.5 size-5 shrink-0 text-success" aria-hidden />
          <ul className="grid gap-1.5 text-body">
            <li>{t('settings.data1')}</li>
            <li>{t('settings.data2')}</li>
            <li>{t('settings.data3')}</li>
            <li className="text-xs text-ink-3">{t('settings.attribution')}</li>
          </ul>
        </div>
      </Panel>

      <div className="flex items-center gap-3 px-1 text-ink-3" dir="ltr">
        <LogoMark className="size-9 text-ink" />
        <div>
          <Wordmark className="h-3 text-ink" />
          <p className="mt-1 text-2xs">{t('settings.tagline')}</p>
        </div>
      </div>

      <Modal open={confirm} onOpenChange={setConfirm} title={t('settings.reset')} className="max-w-md">
        <p className="text-body">{t('settings.resetConfirm')}</p>
        <div className="mt-4 flex justify-end gap-2">
          <Button onClick={() => setConfirm(false)}>{t('common.cancel')}</Button>
          <Button
            variant="primary"
            onClick={() => {
              resetWorkflow()
              clearChat()
              setConfirm(false)
              toast.success(t('settings.resetDone'))
            }}
          >
            {t('settings.resetAction')}
          </Button>
        </div>
      </Modal>
    </div>
  )
}
