import { useTranslation } from 'react-i18next'
import { Link } from 'react-router'
import { LogoMark } from '@/components/shared/Logo'
import { Button } from '@/components/ui/button'

export function NotFoundPage() {
  const { t } = useTranslation()
  return (
    <div className="grid min-h-[60vh] place-content-center justify-items-center gap-3 text-center">
      <LogoMark className="size-16 text-ink" />
      <h1 className="text-xl font-semibold">{t('notFound.title')}</h1>
      <p className="text-body text-ink-3">{t('notFound.hint')}</p>
      <Button asChild variant="primary">
        <Link to="/overview">{t('nav.home')}</Link>
      </Button>
    </div>
  )
}
