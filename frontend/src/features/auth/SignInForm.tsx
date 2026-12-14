/** The sign-in form. The password is checked by the server, never in the browser. */
import { ArrowRight, Eye, EyeOff, LoaderCircle, LogOut } from 'lucide-react'
import { useEffect, useRef, useState, type ComponentProps, type FormEvent, type ReactNode, type Ref } from 'react'
import { useTranslation } from 'react-i18next'
import { useNavigate } from 'react-router'
import { z } from 'zod'
import { Button } from '@/components/ui/button'
import { signInToServer } from '@/lib/live'
import { useSession } from '@/stores/session'

// The account has a user name; the server checks the password and keeps only its hash.
const credentials = z.object({ email: z.string().min(1), password: z.string().min(4) })

function Field({ id, label, error, trailing, ...props }: ComponentProps<'input'> & { id: string; label: string; error?: string; trailing?: ReactNode }) {
  return (
    <div className="min-w-0">
      <label htmlFor={id} className="mb-1.5 block text-xs font-medium text-ink-2">
        {label}
      </label>
      <div className="flex items-center border border-field-line bg-surface pe-1.5 focus-within:border-brand focus-within:ring-1 focus-within:ring-brand has-aria-invalid:border-critical">
        <input
          id={id}
          dir="ltr"
          aria-invalid={error ? true : undefined}
          aria-describedby={error ? `${id}-error` : undefined}
          className="h-12 w-full min-w-0 bg-transparent px-3.5 text-base text-ink outline-none sm:text-sm rtl:text-right"
          {...props}
        />
        {trailing}
      </div>
      {error && (
        <p id={`${id}-error`} role="alert" className="mt-1 text-xs text-critical-ink">
          {error}
        </p>
      )}
    </div>
  )
}

export function SignInForm({ emailRef, target }: { emailRef: Ref<HTMLInputElement>; target: string }) {
  const { t } = useTranslation()
  const navigate = useNavigate()
  const { signedIn, signIn, signOut } = useSession()
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [revealed, setRevealed] = useState(false)
  const [invalid, setInvalid] = useState({ email: false, password: false })
  const [busy, setBusy] = useState(false)
  const [refused, setRefused] = useState<'wrong' | 'locked' | 'down' | null>(null)
  const timer = useRef(0)

  useEffect(() => () => window.clearTimeout(timer.current), [])

  const submit = (event: FormEvent) => {
    event.preventDefault()
    const result = credentials.safeParse({ email: email.trim(), password })
    const fields = result.success ? {} : z.flattenError(result.error).fieldErrors
    setInvalid({ email: 'email' in fields, password: 'password' in fields })
    if (!result.success) return
    setBusy(true)
    setRefused(null)
    signInToServer(email.trim(), password).then(
      () => {
        signIn()
        void navigate(target, { replace: true })
      },
      (error: Error) => {
        setBusy(false)
        setRefused(error.message === '401' ? 'wrong' : error.message === '429' ? 'locked' : 'down')
      },
    )
  }

  if (signedIn)
    return (
      <div className="mt-6 grid gap-3">
        <Button variant="primary" size="lg" className="h-12" onClick={() => void navigate(target)}>
          {t('auth.continue')}
          <ArrowRight className="rtl:rotate-180" />
        </Button>
        <Button size="lg" className="h-12" onClick={signOut}>
          <LogOut className="rtl:-scale-x-100" />
          {t('profile.signOut')}
        </Button>
      </div>
    )

  return (
    <form className="mt-6 grid gap-4" onSubmit={submit} method="post" autoComplete="off" noValidate>
      <Field ref={emailRef} id="email" type="text" autoCapitalize="none" label={t('auth.email')} value={email} onChange={(e) => setEmail(e.target.value)} error={invalid.email ? t('auth.errorEmail') : undefined} />
      <Field
        id="password"
        type={revealed ? 'text' : 'password'}
        label={t('auth.password')}
        value={password}
        onChange={(e) => setPassword(e.target.value)}
        autoComplete="off"
        error={invalid.password ? t('auth.errorPassword') : undefined}
        trailing={
          <Button variant="ghost" size="icon" className="shrink-0" aria-pressed={revealed} aria-label={revealed ? t('auth.hide') : t('auth.show')} onClick={() => setRevealed((v) => !v)}>
            {revealed ? <EyeOff /> : <Eye />}
          </Button>
        }
      />
      {refused && (
        <p role="alert" className="text-xs text-critical-ink">
          {t(`auth.refused.${refused}`)}
        </p>
      )}
      <Button type="submit" variant="primary" size="lg" disabled={busy} className="mt-1 h-12 w-full">
        {busy && <LoaderCircle className="animate-spin" />}
        {busy ? t('auth.submitting') : t('auth.submit')}
        {!busy && <ArrowRight className="rtl:rotate-180" />}
      </Button>
    </form>
  )
}
