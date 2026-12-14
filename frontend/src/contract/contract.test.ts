/** The frontend and the backend each keep a copy of the API contract. They must be identical. */
import { existsSync, readFileSync, readdirSync } from 'node:fs'
import { describe, expect, it } from 'vitest'

const here = 'src/contract'
const there = '../backend/src/contract'
const files = (dir: string) => readdirSync(dir).filter((name) => !name.endsWith('.test.ts')).sort()
const read = (path: string) => readFileSync(path, 'utf8').replace(/\r\n/g, '\n')

describe.skipIf(!existsSync(there))('API contract', () => {
  it('has the same files on both sides', () => {
    expect(files(here)).toEqual(files(there))
  })

  it.each(files(here))('%s is identical', (name) => {
    expect(read(`${here}/${name}`)).toBe(read(`${there}/${name}`))
  })
})
