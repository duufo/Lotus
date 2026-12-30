import { useLayoutEffect, useRef, type ReactNode, type HTMLAttributes } from 'react'
import { motion, useMotionValue, useSpring, useTransform } from 'motion/react'
import { useReducedMotion } from './useReducedMotion'

type Props<T extends string> = Omit<HTMLAttributes<HTMLDivElement>, 'onChange'> & {
  animate?: boolean
  actions?: boolean
  as?: 'div' | 'nav'
} & (
    | { children: ReactNode; options?: never; value?: never; onChange?: never }
    | {
        children?: never
        options: { key: T; label: ReactNode; icon?: ReactNode }[]
        value: T
        onChange: (key: T) => void
      }
  )
const spring = { stiffness: 630, damping: 27, mass: 0.6 }
export function RubberSegment<T extends string>({
  as: Tag = 'div',
  actions = false,
  options,
  value,
  onChange,
  children,
  animate = true,
  className = 'bits-segments',
  ...rest
}: Props<T>) {
  const group = useRef<HTMLDivElement>(null)
  const reduced = useReducedMotion()
  const left = useMotionValue(0),
    right = useMotionValue(0),
    top = useMotionValue(0)
  const x = useSpring(left, spring),
    end = useSpring(right, { ...spring, damping: 22 })
  const y = useSpring(top, spring)
  const scaleX = useTransform(() => Math.max(0, end.get() - x.get()))
  const ready = useRef(false)
  const pressed = useRef<HTMLElement | null>(null)
  const refresh = useRef(() => {})
  const press = (target: EventTarget | null) => {
    if (!actions || !animate || reduced) return
    pressed.current = target instanceof Element ? target.closest('button') : null
    refresh.current()
  }
  const last = useRef<HTMLElement | null>(null)
  useLayoutEffect(() => {
    const root = group.current!
    const measure = () => {
      const active = actions
        ? pressed.current
        : last.current?.matches('[aria-pressed=true]') && root.contains(last.current)
          ? last.current
          : root.querySelector<HTMLElement>(':scope > button[aria-pressed=true]:not([data-independent])')
      if (actions && !active) {
        right.set(left.get())
        return
      }
      const start = active?.offsetLeft ?? 0
      const width = active?.offsetWidth ?? 0
      const line = (active?.offsetTop ?? 0) + (active?.offsetHeight ?? 0) - 3
      left.set(start + width * 0.2)
      right.set(start + width * 0.8)
      top.set(line)
      if (!ready.current || !animate || reduced || !active) {
        x.jump(left.get())
        end.jump(right.get())
        y.jump(line)
      }
      ready.current = !!active
    }
    refresh.current = measure
    measure()
    if (actions) return
    const selection = new MutationObserver(measure)
    selection.observe(root, {
      subtree: true,
      childList: true,
      attributes: true,
      attributeFilter: ['aria-pressed'],
    })
    const observer = new ResizeObserver(measure)
    observer.observe(root)
    for (const button of root.querySelectorAll(':scope > button')) observer.observe(button)
    return () => {
      observer.disconnect()
      selection.disconnect()
    }
  }, [actions, animate, reduced, left, right, top, x, end, y])
  return (
    <Tag
      role={Tag === 'nav' ? undefined : 'group'}
      {...rest}
      className={className}
      ref={group}
      onPointerDownCapture={(e) => press(e.target)}
      onPointerUpCapture={() => press(null)}
      onPointerLeave={() => press(null)}
      onPointerCancel={() => press(null)}
      onKeyDownCapture={(e) => {
        if (e.key === ' ' || e.key === 'Enter') press(e.target)
      }}
      onKeyUp={() => press(null)}
      onBlur={() => press(null)}
      onClickCapture={(e) => {
        last.current = (e.target as Element).closest('button[aria-pressed]:not([data-independent])')
      }}
      style={{ position: 'relative', ...rest.style }}
      onKeyDown={(e) => {
        const dir = e.key === 'ArrowRight' ? 1 : e.key === 'ArrowLeft' ? -1 : 0
        if (actions || !dir || e.target === e.currentTarget) return
        const buttons = Array.from(
          e.currentTarget.querySelectorAll<HTMLButtonElement>(
            ':scope > button[aria-pressed]:not(:disabled,[data-independent])',
          ),
        )
        if (!buttons.includes(e.target as HTMLButtonElement)) return
        e.preventDefault()
        e.stopPropagation()
        const next =
          buttons[(buttons.indexOf(e.target as HTMLButtonElement) + dir + buttons.length) % buttons.length]
        next.focus()
        next.click()
      }}
    >
      {options
        ? options.map((item) => (
            <button
              type="button"
              key={item.key}
              aria-pressed={value === item.key}
              onClick={() => onChange?.(item.key)}
            >
              {item.icon}
              {item.label}
            </button>
          ))
        : children}
      <motion.b
        aria-hidden="true"
        style={{
          position: 'absolute',
          top: 0,
          left: 0,
          width: 1,
          height: 2,
          pointerEvents: 'none',
          zIndex: 2,
          transformOrigin: 'left',
          background: 'rgb(var(--c-accent,132 182 245))',
          x,
          y,
          scaleX,
        }}
      />
    </Tag>
  )
}
