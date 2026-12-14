import { create } from 'zustand'
import { createJSONStorage, persist } from 'zustand/middleware'

interface Session {
  signedIn: boolean
  signIn: () => void
  signOut: () => void
  /** The server no longer recognises the session: forget it here without calling back. */
  expire: () => void
}

/** The server decides, with its own cookie; this flag only mirrors what it answered. */
export const useSession = create<Session>()(
  persist(
    (set) => ({
      signedIn: false,
      signIn: () => set({ signedIn: true }),
      signOut: () => {
        void fetch('/api/logout', { method: 'POST', headers: { 'content-type': 'application/json' }, body: '{}' }).then((r) => r.text())
        set({ signedIn: false })
      },
      expire: () => set({ signedIn: false }),
    }),
    { name: 'vortex-session', storage: createJSONStorage(() => sessionStorage) },
  ),
)
