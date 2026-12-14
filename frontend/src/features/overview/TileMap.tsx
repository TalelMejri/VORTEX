/** Tunisia as 24 equal squares placed roughly where they are: small governorates stay readable. */
import { useTranslation } from 'react-i18next'
import { Link } from 'react-router'
import { useFormat } from '@/hooks/useFormat'
import { useGeoName } from '@/hooks/useGeoName'
import { cn } from '@/lib/cn'
import { SHARE_VAR } from '@/lib/palette'
import { shareBandOf, SHARE_BANDS } from '@/contract/score'
import type { ScopeStats } from '@/services'

/** [column, row, abbreviation] */
export const TILES: Record<string, [number, number, string]> = {
  bizerte: [2, 0, 'BIZ'],
  jendouba: [0, 1, 'JEN'],
  beja: [1, 1, 'BEJ'],
  manouba: [2, 1, 'MAN'],
  ariana: [3, 1, 'ARI'],
  kef: [0, 2, 'KEF'],
  siliana: [1, 2, 'SIL'],
  'ben-arous': [2, 2, 'BAR'],
  tunis: [3, 2, 'TUN'],
  nabeul: [4, 2, 'NAB'],
  kasserine: [0, 3, 'KAS'],
  kairouan: [1, 3, 'KAI'],
  zaghouan: [2, 3, 'ZAG'],
  sousse: [3, 3, 'SOU'],
  gafsa: [0, 4, 'GAF'],
  'sidi-bouzid': [1, 4, 'SBZ'],
  sfax: [2, 4, 'SFX'],
  mahdia: [3, 4, 'MAH'],
  monastir: [4, 3, 'MST'],
  tozeur: [0, 5, 'TOZ'],
  kebili: [1, 5, 'KEB'],
  gabes: [2, 5, 'GAB'],
  tataouine: [2, 6, 'TAT'],
  medenine: [3, 6, 'MED'],
}

export function TileMap({ governorates, className }: { governorates: ScopeStats[]; className?: string }) {
  const { t, i18n } = useTranslation()
  const f = useFormat()
  const name = useGeoName()
  const worst = [...governorates].sort((a, b) => (b.shareUnder65 ?? 0) - (a.shareUnder65 ?? 0)).slice(0, 5)

  return (
    <section className={cn('panel flex min-w-0 flex-col', className)} aria-labelledby="tiles-title">
      <header className="border-b-2 border-ink px-4 pt-3 pb-2.5">
        <h2 id="tiles-title" className="text-xl font-extrabold">
          {t('overview.governorates.title')}
        </h2>
        <p className="text-xs text-ink-3">{t('overview.governorates.subtitle')}</p>
      </header>
      <div className="grid flex-1 items-start gap-4 p-4 sm:grid-cols-[minmax(0,1fr)_minmax(130px,170px)]">
        {/* Geography does not mirror: the tile map stays west-to-east in every language. */}
        <div className="mx-auto grid w-full max-w-[330px] grid-cols-5 gap-1" dir="ltr">
          {governorates.map((g) => {
            const [column, row, code] = TILES[g.id]
            const band = shareBandOf(g.shareUnder65)
            return (
              <Link
                key={g.id}
                to={`/map/${g.id}`}
                title={name(g.id)}
                aria-label={`${name(g.id)}: ${f.percent0(g.shareUnder65 ?? 0)} ${t('inspector.under65')}`}
                style={{ gridColumnStart: column + 1, gridRowStart: row + 1, background: `color-mix(in srgb, ${SHARE_VAR[band]} 30%, var(--surface))`, borderColor: SHARE_VAR[band] }}
                className="flex aspect-square flex-col items-center justify-center border-b-4 transition-transform hover:-translate-y-0.5"
              >
                <span className={cn('leading-none text-ink', i18n.language === 'ar' ? 'max-w-full truncate px-0.5 text-2xs' : 'font-mono text-2xs')}>{i18n.language === 'ar' ? name(g.id) : code}</span>
                <span className="tnum mt-1 text-body leading-none font-bold">{f.percent0(g.shareUnder65 ?? 0)}</span>
              </Link>
            )
          })}
        </div>
        <div>
          <ol className="grid">
            {worst.map((g, i) => (
              <li key={g.id} className="border-b border-line last:border-0">
                <Link to={`/map/${g.id}`} className="flex items-baseline gap-2 py-2 hover:text-brand-ink">
                  <span className="font-display text-lg font-extrabold text-ink-3">{f.int(i + 1)}</span>
                  <span className="min-w-0 flex-1 truncate text-body font-medium">{name(g.id)}</span>
                  <span className="tnum text-body font-semibold">{f.percent0(g.shareUnder65 ?? 0)}</span>
                </Link>
              </li>
            ))}
          </ol>
          <ul className="mt-3 grid gap-1 text-2xs text-ink-3">
            {SHARE_BANDS.map((band) => (
              <li key={band} className="flex items-center gap-1.5">
                <span className="size-2" style={{ background: SHARE_VAR[band] }} aria-hidden />
                {t(`shareBand.${band}`)}
              </li>
            ))}
          </ul>
        </div>
      </div>
    </section>
  )
}
