import { useEffect } from 'react'
import { motion, useMotionValue, useSpring, useTransform } from 'motion/react'
import { useReducedMotion } from './useReducedMotion'

// The enclosing switch button owns semantics, focus and activation.
export function SquishSwitch({ checked, animate = true }: { checked: boolean; animate?: boolean }) {
  const reduced = useReducedMotion()
  const target = useMotionValue(Number(checked))
  const position = useSpring(target, { stiffness: 650, damping: 24, mass: 0.55 })
  const x = useTransform(position, (v) => 18 * v)
  const scaleX = useTransform(position, [0, 0.5, 1], [1, 1.36, 1], { clamp: false })
  const scaleY = useTransform(scaleX, (v) => 1 / Math.max(0.82, v))
  useEffect(() => {
    target.set(Number(checked))
  }, [checked, target])
  return (
    <span
      aria-hidden="true"
      className="bits-toggle"
      data-on={checked}
      style={{
        display: 'block',
        width: 42,
        height: 24,
        flex: '0 0 42px',
        padding: 3,
        borderRadius: 24,
        background: checked
          ? 'var(--brand,rgb(var(--c-accent, 132 182 245)))'
          : 'rgb(var(--c-white,255 255 255)/.28)',
      }}
    >
      <motion.b
        style={{
          display: 'block',
          width: 18,
          height: 18,
          borderRadius: 18,
          background: checked ? 'var(--on,rgb(var(--c-page,15 15 18)))' : 'rgb(var(--c-white,255 255 255))',
          ...(animate && !reduced ? { x, scaleX, scaleY } : { x: checked ? 18 : 0 }),
        }}
      />
    </span>
  )
}
