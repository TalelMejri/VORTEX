import { create } from 'zustand'
import { createJSONStorage, persist } from 'zustand/middleware'

export interface InstallPromptEvent extends Event {
  prompt: () => Promise<void>
  userChoice: Promise<{ outcome: 'accepted' | 'dismissed' }>
}

interface AppState {
  commandOpen: boolean
  mobileNavOpen: boolean
  installPrompt: InstallPromptEvent | null
  setCommandOpen: (open: boolean) => void
  setMobileNavOpen: (open: boolean) => void
  install: () => Promise<boolean>
}

export const useApp = create<AppState>()((set, get) => ({
  commandOpen: false,
  mobileNavOpen: false,
  installPrompt: null,
  setCommandOpen: (commandOpen) => set({ commandOpen }),
  setMobileNavOpen: (mobileNavOpen) => set({ mobileNavOpen }),
  install: async () => {
    const event = get().installPrompt
    if (!event) return false
    await event.prompt()
    const { outcome } = await event.userChoice
    set({ installPrompt: null })
    return outcome === 'accepted'
  },
}))

window.addEventListener('beforeinstallprompt', (event) => {
  event.preventDefault()
  useApp.setState({ installPrompt: event as InstallPromptEvent })
})
window.addEventListener('appinstalled', () => useApp.setState({ installPrompt: null }))

export type ActionStatus = 'new' | 'progress' | 'resolved'

interface WorkflowState {
  statuses: Record<string, ActionStatus>
  read: string[]
  setStatus: (id: string, status: ActionStatus) => void
  markRead: (ids: string[]) => void
  reset: () => void
}

const serverStorage = {
  getItem: async () => {
    const response = await fetch('/api/workflow')
    const body = await response.text()
    return response.ok ? body : null
  },
  setItem: async (_name: string, value: string) => {
    const response = await fetch('/api/workflow', { method: 'PUT', headers: { 'content-type': 'application/json' }, body: value })
    await response.text()
  },
  removeItem: async () => {},
}

/** Workflow state only: action statuses and read notifications, never customer data. */
export const useWorkflow = create<WorkflowState>()(
  persist(
    (set) => ({
      statuses: {},
      read: [],
      setStatus: (id, status) => set((s) => ({ statuses: { ...s.statuses, [id]: status } })),
      markRead: (ids) => set((s) => ({ read: [...new Set([...s.read, ...ids])] })),
      reset: () => set({ statuses: {}, read: [] }),
    }),
    { name: 'vortex-workflow', storage: createJSONStorage(() => serverStorage), skipHydration: true },
  ),
)
