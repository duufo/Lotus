import { createContext, memo, useContext, type HTMLAttributes } from 'react'
import { DesktopMotion } from '../CoverTilt'
import SpotlightCard from '../SpotlightCard'
import BlurText from '../BlurText'

export const Presentation = createContext<'off' | 'light' | 'dark'>('off')
export const response = { type: 'spring', stiffness: 440, damping: 34, mass: 0.8 } as const

export const SectionTitle = memo(function SectionTitle({ text }: { text: string }) {
  const mode = useContext(Presentation)
  if (mode === 'off') return <>{text}</>
  return <BlurText text={text} trigger="load" delay={26} stepDuration={0.17}
    animationFrom={{ opacity: 0.65, y: 5 }} animationTo={[{ opacity: 1, y: 0 }]} />
})

export function FeaturePanel({ as: Container = 'div', ...props }: HTMLAttributes<HTMLDivElement> & {as?: 'div' | 'section' | 'article'}) {
  const active = useContext(DesktopMotion)
  const mode = useContext(Presentation)
  if (mode === 'off') return <Container {...props}/>
  return <SpotlightCard as={Container} disabled={active === false} {...props} theme={mode} flare={false} spotlightSize={340}
    spotlightColor="rgb(var(--c-accent))" intensity={0.12} borderGlow={0} />
}
