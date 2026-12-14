/** The session, and the server's description of the data it loaded. */
import { create } from 'zustand'
import { setNow } from '@/contract/reference'
import type { Reference } from '@/contract/types'
import { api } from '@/services/remote'
import { useWorkflow } from '@/stores/app'
import { useSession } from '@/stores/session'
import i18n from './i18n'

export const useReference = create<{ data: Reference | null }>(() => ({ data: null }))

const loadReference = async () => {
  const data = await api<Reference>('/api/reference')
  setNow(data.asOf)
  // Typology codes are labelled by the challenge's own list, in the language it is written in.
  for (const language of ['en', 'fr', 'ar']) i18n.addResourceBundle(language, 'translation', { typology: { code: data.codes } }, true, true)
  useReference.setState({ data })
  await useWorkflow.persist.rehydrate()
}

export const signInToServer = async (username: string, password: string) => {
  await api('/api/login', { username, password })
  await loadReference()
}

/** Run before the first render, so a reload keeps the visitor signed in. */
export const startLive = async () => {
  try {
    await api('/api/session')
    await loadReference()
    useSession.getState().signIn()
  } catch {
    useSession.getState().expire()
  }
}
