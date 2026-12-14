/** An abstract orbit pattern unique to each token: identity without any personal attribute. */
import { useMemo } from 'react'
import { createRng } from '@/lib/rng'

export function CustomerGlyph({ token, className }: { token: string; className?: string }) {
  const arcs = useMemo(() => {
    const rng = createRng([...token].reduce((s, c) => s * 31 + c.charCodeAt(0), 7))
    return [17, 12, 7].map((r, i) => ({ r, dash: rng.between(0.35, 0.75) * 2 * Math.PI * r, turn: rng.int(0, 359), color: i === 1 ? '#FFB066' : i === 2 ? '#FFFFFF' : '#FF7900' }))
  }, [token])
  return (
    <svg viewBox="0 0 48 48" className={`shrink-0 ${className ?? 'size-10'}`} aria-hidden>
      <rect width="48" height="48" rx="8" fill="#0c111c" />
      {arcs.map((a) => (
        <circle key={a.r} cx="24" cy="24" r={a.r} fill="none" stroke={a.color} strokeWidth="3" strokeLinecap="round" strokeDasharray={`${a.dash} ${2 * Math.PI * a.r}`} transform={`rotate(${a.turn} 24 24)`} />
      ))}
      <circle cx="24" cy="24" r="2.5" fill="#FF7900" />
    </svg>
  )
}
