import { create } from 'zustand'
import { persist } from 'zustand/middleware'
import { INSIGHT_IDS, type InsightId } from '@/services'

export interface Message {
  id: number
  /** A suggested question, or free text typed by the user. */
  question: { id: InsightId } | { text: string }
  answer: InsightId | null
}

export interface Conversation {
  id: number
  messages: Message[]
}

interface ChatState {
  conversations: Conversation[]
  activeId: number
  newConversation: () => void
  select: (id: number) => void
  ask: (question: Message['question'], answer: InsightId | null) => void
  clear: () => void
}

const KEYWORDS: Record<InsightId, RegExp> = {
  churnGovernorates: /gouvernorat|governorate|region|région|ولاية|الولايات|ولايات/i,
  sitesAttention: /site|network|réseau|antenne|موقع|المواقع|الشبكة/i,
  qoeDrivers: /qoe|experience|expérience|factor|facteur|quality|qualité|جودة|تجربة|عوامل/i,
  priorityCustomers: /customer|client|priorit|contact|appeler|call|حريف|الحرفاء|أولوية/i,
  mobileVsMaxbox: /maxbox|mobile|compare|comparer|box|قارن|الجوال/i,
}

/** Keyword matching, not a language model: typed text is routed to one of the calculations, or to none. */
export const matchIntent = (text: string): InsightId | null => {
  // "Compare mobile and Maxbox" and region or churn questions are checked before the broader words.
  const order: InsightId[] = ['mobileVsMaxbox', 'churnGovernorates', 'sitesAttention', 'qoeDrivers', 'priorityCustomers']
  return order.find((id) => KEYWORDS[id].test(text)) ?? (INSIGHT_IDS.find((id) => text === id) || null)
}

export const useChat = create<ChatState>()(
  persist(
    (set) => ({
      conversations: [{ id: 1, messages: [] }],
      activeId: 1,
      newConversation: () =>
        set((s) => {
          const empty = s.conversations.find((c) => c.messages.length === 0)
          if (empty) return { activeId: empty.id }
          const id = Math.max(0, ...s.conversations.map((c) => c.id)) + 1
          return { conversations: [{ id, messages: [] }, ...s.conversations].slice(0, 12), activeId: id }
        }),
      select: (activeId) => set({ activeId }),
      ask: (question, answer) =>
        set((s) => ({
          conversations: s.conversations.map((c) => (c.id === s.activeId ? { ...c, messages: [...c.messages, { id: c.messages.length + 1, question, answer }] } : c)),
        })),
      clear: () => set({ conversations: [{ id: 1, messages: [] }], activeId: 1 }),
    }),
    { name: 'vortex-chat' },
  ),
)
