import { describe, expect, it } from 'vitest'
import { cn } from './cn'

describe('class merging with the type scale', () => {
  it('keeps a named size next to a text colour', () => {
    expect(cn('text-2xs', 'text-ink-3')).toBe('text-2xs text-ink-3')
    expect(cn('text-body text-ink', 'text-white')).toBe('text-body text-white')
  })

  it('lets a later size win over an earlier one', () => {
    expect(cn('text-xs', 'text-body')).toBe('text-body')
  })
})
