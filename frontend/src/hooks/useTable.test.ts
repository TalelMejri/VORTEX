import { describe, expect, it } from 'vitest'
import { toCsv } from '@/lib/csv'
import { filterRows, paginate, sortRows } from './useTable'

const rows = [
  { id: 'b', v: 2 },
  { id: 'a', v: null },
  { id: 'c', v: 9 },
]

describe('table helpers', () => {
  it('filters case-insensitively', () => {
    expect(filterRows(rows, ' B ', (r) => r.id)).toEqual([rows[0]])
    expect(filterRows(rows, '', (r) => r.id)).toHaveLength(3)
  })

  it('sorts both ways and keeps missing values last', () => {
    expect(sortRows(rows, (r) => r.v, 'asc').map((r) => r.id)).toEqual(['b', 'c', 'a'])
    expect(sortRows(rows, (r) => r.v, 'desc').map((r) => r.id)).toEqual(['c', 'b', 'a'])
    expect(sortRows(rows, (r) => r.id, 'asc').map((r) => r.id)).toEqual(['a', 'b', 'c'])
  })

  it('paginates and clamps the page number', () => {
    expect(paginate(rows, 9, 2)).toEqual({ rows: [rows[2]], page: 2, pages: 2, total: 3 })
    expect(paginate([], 1, 10)).toEqual({ rows: [], page: 1, pages: 1, total: 0 })
  })

  it('escapes CSV cells and neutralises formulas', () => {
    expect(toCsv(['a', 'b'], [['x,y', '=SUM(A1)']])).toBe('a,b\r\n"x,y",\'=SUM(A1)')
    expect(toCsv(['n'], [[-3]])).toBe('n\r\n-3')
  })
})
