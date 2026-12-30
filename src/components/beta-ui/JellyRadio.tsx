import { useEffect, type ReactNode } from 'react'
import { motion, useMotionValue, useSpring, useTransform } from 'motion/react'
import { useReducedMotion } from './useReducedMotion'
type Props = { selected: boolean; children: ReactNode; onSelect: () => void; animate?: boolean }
export function JellyRadio({ selected, children, onSelect, animate = true }: Props) {
  const reduce = useReducedMotion()
  const value = useMotionValue(+selected)
  const progress = useSpring(value, { stiffness: 620, damping: 17, mass: 0.48 })
  const scaleX = useTransform(progress, [0, 0.6, 1], [0.45, 1.35, 1], { clamp: false })
  const scaleY = useTransform(progress, [0, 0.6, 1], [0.45, 0.75, 1], { clamp: false })
  useEffect(() => {
    value.set(+selected)
  }, [value, selected])
  return (
    <button
      type="button"
      role="radio"
      aria-checked={selected}
      tabIndex={selected ? 0 : -1}
      className="inline-flex min-h-9 items-center justify-center gap-2 rounded-xl px-3 text-xs font-semibold focus-visible:outline"
      onClick={onSelect}
      onKeyDown={(e) => {
        const dir = ['ArrowLeft', 'ArrowUp'].includes(e.key)
          ? -1
          : ['ArrowRight', 'ArrowDown'].includes(e.key)
            ? 1
            : 0
        if (!dir) return
        e.preventDefault()
        e.stopPropagation()
        const radios = Array.from(
          e.currentTarget.parentElement!.querySelectorAll<HTMLButtonElement>(':scope > [role=radio]'),
        )
        const next = radios[(radios.indexOf(e.currentTarget) + dir + radios.length) % radios.length]
        next.focus()
        next.click()
      }}
    >
      <span
        aria-hidden
        className="grid h-4 w-4 shrink-0 place-items-center rounded-full border border-current"
      >
        <motion.b
          className="block h-2.5 w-2.5 rounded-full"
          style={{
            background: 'rgb(var(--c-accent,132 182 245))',
            ...(animate && !reduce ? { scaleX, scaleY, opacity: progress } : { opacity: +selected }),
          }}
        />
      </span>
      {children}
    </button>
  )
}
