import { useEffect, useState, type RefObject } from 'react'

// Rebuild only after the browser restores the existing context.
export function useCanvasRecovery(ref: RefObject<HTMLCanvasElement | null>) {
  const [lost, setLost] = useState(false)
  useEffect(() => {
    const canvas = ref.current
    if (!canvas) return
    const lose = (e: Event) => {
      e.preventDefault()
      setLost(true)
    }
    const restore = () => setLost(false)
    canvas.addEventListener('webglcontextlost', lose)
    canvas.addEventListener('webglcontextrestored', restore)
    return () => {
      canvas.removeEventListener('webglcontextlost', lose)
      canvas.removeEventListener('webglcontextrestored', restore)
    }
  }, [ref])
  return lost
}
