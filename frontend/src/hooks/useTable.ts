/** Reusable filtering, sorting and pagination, independent of any presentation. */
import { useMemo, useState } from 'react'

export type SortDirection = 'asc' | 'desc'
export interface SortState {
  key: string
  direction: SortDirection
}

export const filterRows = <T>(rows: T[], query: string, text: (row: T) => string): T[] => {
  const q = query.trim().toLowerCase()
  return q ? rows.filter((r) => text(r).toLowerCase().includes(q)) : rows
}

export const sortRows = <T>(rows: T[], value: (row: T) => string | number | null, direction: SortDirection): T[] => {
  const sign = direction === 'asc' ? 1 : -1
  return [...rows].sort((a, b) => {
    const x = value(a)
    const y = value(b)
    // Missing values always sink to the bottom.
    if (x == null || y == null) return x == null ? (y == null ? 0 : 1) : -1
    return typeof x === 'string' ? sign * x.localeCompare(String(y)) : sign * (x - Number(y))
  })
}

export const paginate = <T>(rows: T[], page: number, size: number) => {
  const pages = Math.max(1, Math.ceil(rows.length / size))
  const current = Math.min(Math.max(1, page), pages)
  return { rows: rows.slice((current - 1) * size, current * size), page: current, pages, total: rows.length }
}

export const useTable = <T>(
  rows: T[],
  accessors: Record<string, (row: T) => string | number | null>,
  initialSort: SortState,
  pageSize = 10,
) => {
  const [sort, setSort] = useState<SortState>(initialSort)
  // The page is remembered together with the rows it belongs to: a new filter result starts again
  // from page 1 without ever updating state during render.
  const [position, setPosition] = useState({ rows, page: 1 })
  const page = position.rows === rows ? position.page : 1
  const setPage = (next: number) => setPosition({ rows, page: next })
  const sorted = useMemo(() => {
    const value = accessors[sort.key]
    return value ? sortRows(rows, value, sort.direction) : rows
    // Accessors are stable per table; re-sorting only depends on data and sort state.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [rows, sort])

  return {
    ...paginate(sorted, page, pageSize),
    sort,
    setPage,
    toggleSort: (key: string) => {
      setPage(1)
      setSort((s) => (s.key === key ? { key, direction: s.direction === 'asc' ? 'desc' : 'asc' } : { key, direction: 'desc' }))
    },
  }
}
