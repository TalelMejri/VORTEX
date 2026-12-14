import { readFileSync, readdirSync } from 'node:fs'
import { join } from 'node:path'
import { describe, expect, it } from 'vitest'
import ar from '@/locales/ar/translation.json'
import en from '@/locales/en/translation.json'
import fr from '@/locales/fr/translation.json'

type Tree = { [key: string]: string | Tree }

const flatten = (tree: Tree, prefix = ''): Record<string, string> =>
  Object.entries(tree).reduce<Record<string, string>>((out, [key, value]) => {
    const path = prefix ? `${prefix}.${key}` : key
    return Object.assign(out, typeof value === 'string' ? { [path]: value } : flatten(value, path))
  }, {})

const locales = { en: flatten(en), fr: flatten(fr), ar: flatten(ar) }
const base = (keys: string[]) => new Set(keys.map((k) => k.replace(/_(zero|one|two|few|many|other)$/, '')))
const placeholders = (s: string) => new Set(s.match(/\{\{\w+\}\}/g) ?? [])

const sources = (dir: string): string[] =>
  readdirSync(dir, { withFileTypes: true }).flatMap((entry) =>
    entry.isDirectory() ? sources(join(dir, entry.name)) : /\.tsx?$/.test(entry.name) && !entry.name.endsWith('.test.ts') ? [join(dir, entry.name)] : [],
  )

describe('translations', () => {
  it('have the same keys in the three languages', () => {
    const reference = base(Object.keys(locales.en))
    for (const language of ['fr', 'ar'] as const) {
      const keys = base(Object.keys(locales[language]))
      expect([...reference].filter((k) => !keys.has(k)), `missing in ${language}`).toEqual([])
      expect([...keys].filter((k) => !reference.has(k)), `extra in ${language}`).toEqual([])
    }
  })

  it('keep the same placeholders (count may be omitted by plural forms)', () => {
    for (const language of ['fr', 'ar'] as const)
      for (const [key, text] of Object.entries(locales[language])) {
        const source = locales.en[key]
        if (!source) continue
        const expected = [...placeholders(source)].filter((p) => p !== '{{count}}').sort()
        const actual = [...placeholders(text)].filter((p) => p !== '{{count}}').sort()
        expect(actual, `${language}: ${key}`).toEqual(expected)
      }
  })

  it('define every literal key used in the source', () => {
    const known = base(Object.keys(locales.en))
    const missing = new Set<string>()
    for (const file of sources('src')) {
      for (const match of readFileSync(file, 'utf8').matchAll(/\bt\(\s*'([^']+)'/g)) if (!known.has(match[1])) missing.add(match[1])
    }
    expect([...missing]).toEqual([])
  })
})
