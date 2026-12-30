import { memo } from 'react'
import DotGrid from './DotGrid'
import { useReducedMotion } from './beta-ui/useReducedMotion'

export const PreviewDots = memo(function PreviewDots({
  animate = false, accent, secondary = false,
}: { animate?: boolean; accent?: string; secondary?: boolean }) {
  const reduced = useReducedMotion()
  const moving = animate && !reduced && !secondary
  return (
    <div aria-hidden="true" className="preview-grid">
      <DotGrid key={String(moving)} dotSize={1.9} gap={16} baseColor="#8996ab"
        activeColor={accent || '#ffffff'} opacity={0.52} intro={false}
        mouseInteraction={moving} clickShock={false} paused={!moving} staticGrid={secondary}/>
    </div>
  )
})
