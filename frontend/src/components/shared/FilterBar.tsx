import { RotateCcw } from 'lucide-react'
import { useTranslation } from 'react-i18next'
import { Button } from '@/components/ui/button'
import { SearchInput } from '@/components/ui/controls'
import { Select, type Option } from '@/components/ui/menu'

export interface FilterDef {
  key: string
  label: string
  value: string
  options: Option[]
  onChange: (value: string) => void
}

/** Search plus select filters in one row, with a reset when anything is active. */
export function FilterBar({
  query,
  onQuery,
  placeholder,
  filters,
}: {
  query: string
  onQuery: (value: string) => void
  placeholder: string
  filters: FilterDef[]
}) {
  const { t } = useTranslation()
  const active = query !== '' || filters.some((f) => f.value !== 'all')
  return (
    <div className="flex flex-wrap items-center gap-2 border-b border-line p-3">
      <SearchInput value={query} onChange={onQuery} placeholder={placeholder} className="w-full sm:w-72" />
      {filters.map((f) => (
        <Select
          key={f.key}
          label={f.label}
          value={f.value}
          onChange={f.onChange}
          options={[{ value: 'all', label: t('filter.all', { label: f.label }) }, ...f.options]}
          className="flex-1 sm:flex-none"
        />
      ))}
      {active && (
        <Button
          variant="ghost"
          size="sm"
          onClick={() => {
            onQuery('')
            filters.forEach((f) => f.onChange('all'))
          }}
        >
          <RotateCcw />
          {t('filter.reset')}
        </Button>
      )}
    </div>
  )
}
