/** The likely reason for the next contact: a counted rule, shown with its counts and its test. */
import { useTranslation } from 'react-i18next'
import { useFormat } from '@/hooks/useFormat'
import { familyOf } from '@/contract/reference'
import type { NextContact } from '@/contract/types'

export function NextContactReason({ next, compact = false }: { next: NextContact | null; compact?: boolean }) {
  const { t } = useTranslation()
  const f = useFormat()
  return (
    <div>
      <p className="eyebrow">{t('next.title')}</p>
      {!next ? (
        <p className="mt-1.5 text-body text-ink-2">{t('next.none')}</p>
      ) : (
        <>
          <p className="mt-1.5 flex flex-wrap items-baseline gap-x-2">
            <span className="font-mono text-xl font-medium">{next.code}</span>
            <span className="text-body font-medium">{t(`typology.code.${next.code}`)}</span>
          </p>
          <p className="mt-1 text-xs text-ink-2">
            {t(`family.${familyOf(next.code)}`)} · {t(`next.${next.basis}`, { matches: f.int(next.matches), total: f.int(next.total) })}
          </p>
          {!compact && <p className="mt-1.5 text-2xs text-ink-3">{t('next.test', { hit: f.percent0(next.test.hitRate), baseline: f.percent0(next.test.baseline), tested: f.int(next.test.tested) })}</p>}
        </>
      )}
    </div>
  )
}
