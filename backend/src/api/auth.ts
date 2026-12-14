/**
 * One team account. The password is stored only as a salted scrypt hash, the session is a signed
 * HttpOnly cookie, and repeated failures are slowed down.
 */
import { createHmac, randomBytes, scryptSync, timingSafeEqual } from 'node:crypto'
import { existsSync, readFileSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'

interface Account {
  username: string
  salt: string
  hash: string
  secret: string
}

const HOURS = 8
const COOKIE = 'vortex_session'
const MAX_FAILURES = 8
const WINDOW = 10 * 60_000

const hashOf = (password: string, salt: string) => scryptSync(password, salt, 32).toString('hex')
const same = (a: string, b: string) => a.length === b.length && timingSafeEqual(Buffer.from(a), Buffer.from(b))

export const createAccount = (home: string, username: string, password: string) => {
  const salt = randomBytes(16).toString('hex')
  const account: Account = { username, salt, hash: hashOf(password, salt), secret: randomBytes(32).toString('hex') }
  writeFileSync(join(home, 'auth.json'), JSON.stringify(account), { mode: 0o600 })
}

export const openAuth = (home: string) => {
  const file = join(home, 'auth.json')
  if (!existsSync(file)) {
    // First start: invent a password and leave it in a file only this user can read.
    const password = randomBytes(12).toString('base64url')
    createAccount(home, 'vortex', password)
    writeFileSync(join(home, 'initial-password.txt'), `user: vortex\npassword: ${password}\n`, { mode: 0o600 })
    console.log(`Created the account "vortex". Its password is in ${join(home, 'initial-password.txt')}`)
  }
  const account = JSON.parse(readFileSync(file, 'utf8')) as Account
  const sign = (text: string) => createHmac('sha256', account.secret).update(text).digest('base64url')
  const failures: number[] = []

  return {
    locked(): boolean {
      while (failures.length && Date.now() - failures[0] > WINDOW) failures.shift()
      return failures.length >= MAX_FAILURES
    },
    check(username: string, password: string): boolean {
      // The hash is computed even for a wrong name, so both failures take the same time.
      const match = same(hashOf(password, account.salt), account.hash) && username === account.username
      if (!match) failures.push(Date.now())
      else failures.length = 0
      return match
    },
    cookie(secure: boolean): string {
      const expires = Date.now() + HOURS * 3_600_000
      const body = `${Buffer.from(account.username).toString('base64url')}.${expires}`
      return `${COOKIE}=${body}.${sign(body)}; HttpOnly; SameSite=Strict; Path=/; Max-Age=${HOURS * 3600}${secure ? '; Secure' : ''}`
    },
    clear: `${COOKIE}=; HttpOnly; SameSite=Strict; Path=/; Max-Age=0`,
    /** The signed-in user name, or null. */
    who(header: string | undefined): string | null {
      const value = header?.split(';').map((p) => p.trim()).find((p) => p.startsWith(`${COOKIE}=`))?.slice(COOKIE.length + 1)
      const [name, expires, signature] = value?.split('.') ?? []
      if (!signature || !same(signature, sign(`${name}.${expires}`)) || Number(expires) < Date.now()) return null
      return Buffer.from(name, 'base64url').toString()
    },
  }
}
