/** Global search (Ctrl/Cmd + K): pages, governorates, delegations, sites and customer tokens. */
import * as Dialog from '@radix-ui/react-dialog'
import { Command } from 'cmdk'
import { Map as MapIcon, RadioTower, Search, UserRound } from 'lucide-react'
import { useEffect, useMemo, useState, type ComponentType } from 'react'
import { useTranslation } from 'react-i18next'
import { useNavigate } from 'react-router'
import { useCustomerSearch, useSites } from '@/hooks/queries'
import { useGeoName } from '@/hooks/useGeoName'
import { DELEGATIONS, GOVERNORATES } from '@/contract/reference'
import { useApp } from '@/stores/app'
import { ALL_NAV } from './nav'

export interface SearchHit {
  id: string
  label: string
  hint: string
  href: string
  icon: ComponentType<{ className?: string }>
  group: 'pages' | 'places' | 'sites' | 'customers'
}

const NO_FILTERS = {}

const fold = (s: string) => s.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase()

/** Shared by the command palette and the map search box. */
export const usePlaceSearch = (query: string, limit = 6): SearchHit[] => {
  const { t } = useTranslation()
  const name = useGeoName()
  const { data: allSites } = useSites(NO_FILTERS)
  return useMemo(() => {
    const q = fold(query.trim())
    if (!q) return []
    const match = (...values: string[]) => values.some((v) => fold(v).includes(q))
    const places: SearchHit[] = [
      ...GOVERNORATES.filter((g) => match(g.name, g.ar)).map((g) => ({ id: g.id, label: name(g.id), hint: t('geo.governorate'), href: `/map/${g.id}`, icon: MapIcon, group: 'places' as const })),
      ...DELEGATIONS.filter((d) => match(d.name, d.ar)).map((d) => ({
        id: d.id,
        label: name(d.id),
        hint: `${t('geo.delegation')} · ${name(d.governorateId)}`,
        href: `/map/${d.governorateId}/${d.id.split('.')[1]}`,
        icon: MapIcon,
        group: 'places' as const,
      })),
    ].slice(0, limit)
    const sites: SearchHit[] = (allSites ?? [])
      .filter((s) => match(s.id))
      .slice(0, limit)
      .map((s) => ({ id: s.id, label: s.id, hint: name(s.governorateId), href: `/map/${s.governorateId}/${s.delegationId.split('.')[1]}/${s.id}`, icon: RadioTower, group: 'sites' }))
    return [...places, ...sites]
  }, [query, limit, name, t, allSites])
}

export function CommandPalette() {
  const { t } = useTranslation()
  const open = useApp((s) => s.commandOpen)
  const setOpen = useApp((s) => s.setCommandOpen)
  const navigate = useNavigate()
  const [query, setQuery] = useState('')
  const places = usePlaceSearch(query)
  const { data: customers = [] } = useCustomerSearch(open ? query : '')
  const name = useGeoName()

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault()
        setOpen(!useApp.getState().commandOpen)
      }
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [setOpen])

  const pages: SearchHit[] = ALL_NAV.map((n) => ({ id: n.key, label: t(`nav.${n.key}`), hint: '', href: n.to, icon: n.icon, group: 'pages' as const })).filter(
    (p) => !query.trim() || fold(p.label).includes(fold(query.trim())),
  )
  const hits: SearchHit[] = [
    ...pages,
    ...places,
    ...(query.trim() ? customers.map((c) => ({ id: c.id, label: c.id, hint: name(c.governorateId), href: `/customers/${c.id}`, icon: UserRound, group: 'customers' as const })) : []),
  ]

  const go = (href: string) => {
    setOpen(false)
    setQuery('')
    void navigate(href)
  }

  return (
    <Dialog.Root
      open={open}
      onOpenChange={(next) => {
        setOpen(next)
        if (!next) setQuery('')
      }}
    >
      <Dialog.Portal>
        <Dialog.Overlay className="fixed inset-0 z-40 bg-[#05080f]/55" />
        <Dialog.Content aria-describedby={undefined} className="fixed inset-x-3 top-[12vh] z-50 mx-auto max-w-xl overflow-hidden rounded-lg border border-line-strong bg-surface text-ink shadow-pop">
          <Dialog.Title className="sr-only">{t('search.title')}</Dialog.Title>
          <Command shouldFilter={false} label={t('search.title')}>
            <div className="flex items-center gap-3 border-b border-line px-4">
              <Search className="size-4 text-ink-3" aria-hidden />
              <Command.Input value={query} onValueChange={setQuery} placeholder={t('search.placeholder')} className="h-12 min-w-0 flex-1 bg-transparent text-sm outline-none placeholder:text-ink-3" />
              <kbd className="rounded-sm border border-line px-1.5 py-0.5 font-mono text-2xs text-ink-3">Esc</kbd>
            </div>
            <Command.List className="max-h-[52vh] overflow-y-auto p-2">
              <Command.Empty className="px-3 py-8 text-center text-xs text-ink-3">{t('search.empty')}</Command.Empty>
              {(['pages', 'places', 'sites', 'customers'] as const).map((group) => {
                const items = hits.filter((h) => h.group === group)
                if (!items.length) return null
                return (
                  <Command.Group key={group} heading={t(`search.group.${group}`)} className="[&_[cmdk-group-heading]]:eyebrow [&_[cmdk-group-heading]]:px-2 [&_[cmdk-group-heading]]:py-1.5">
                    {items.map((h) => (
                      <Command.Item key={h.id} value={`${group}:${h.id}`} onSelect={() => go(h.href)} className="flex cursor-pointer items-center gap-3 rounded-sm px-2.5 py-2 text-body data-[selected=true]:bg-surface-3">
                        <h.icon className="size-4 text-ink-3" />
                        <span className={group === 'sites' || group === 'customers' ? 'font-mono text-xs' : ''}>{h.label}</span>
                        <span className="ms-auto text-xs text-ink-3">{h.hint}</span>
                      </Command.Item>
                    ))}
                  </Command.Group>
                )
              })}
            </Command.List>
          </Command>
        </Dialog.Content>
      </Dialog.Portal>
    </Dialog.Root>
  )
}
