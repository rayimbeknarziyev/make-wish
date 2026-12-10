import { useEffect, useState } from 'react'
export type VisualQuality = 'auto' | 'light' | 'high'
export function useVisualQuality() {
  const [quality, setQuality] = useState<VisualQuality>(
    () => (localStorage.getItem('visual-quality') as VisualQuality) || 'auto',
  )
  const [reduced, setReduced] = useState(
    () => matchMedia('(prefers-reduced-motion: reduce)').matches,
  )
  const [small, setSmall] = useState(
    () => matchMedia('(max-width:600px)').matches,
  )
  const [visible, setVisible] = useState(!document.hidden)
  useEffect(() => {
    const motion = matchMedia('(prefers-reduced-motion: reduce)'),
      screen = matchMedia('(max-width:600px)')
    const updateMotion = () => setReduced(motion.matches),
      updateScreen = () => setSmall(screen.matches)
    motion.addEventListener('change', updateMotion)
    screen.addEventListener('change', updateScreen)
    return () => {
      motion.removeEventListener('change', updateMotion)
      screen.removeEventListener('change', updateScreen)
    }
  }, [])
  const [enabled, setEnabled] = useState(
    document.documentElement.dataset.animations !== 'off',
  )
  useEffect(() => {
    const update = () => {
      setEnabled(document.documentElement.dataset.animations !== 'off')
      setQuality(
        (localStorage.getItem('visual-quality') as VisualQuality) || 'auto',
      )
    }
    const observer = new MutationObserver(update)
    observer.observe(document.documentElement, {
      attributes: true,
      attributeFilter: ['data-animations'],
    })
    window.addEventListener('visual-quality-change', update)
    return () => {
      observer.disconnect()
      window.removeEventListener('visual-quality-change', update)
    }
  }, [])
  useEffect(() => {
    const update = () => setVisible(!document.hidden)
    document.addEventListener('visibilitychange', update)
    return () => document.removeEventListener('visibilitychange', update)
  }, [])
  const light =
    quality === 'light' ||
    (quality === 'auto' &&
      (navigator.hardwareConcurrency <= 4 ||
        small ||
        ((navigator as Navigator & { deviceMemory?: number }).deviceMemory ??
          8) <= 4 ||
        !!(navigator as Navigator & { connection?: { saveData?: boolean } })
          .connection?.saveData))
  return {
    quality,
    setQuality: (q: VisualQuality) => {
      localStorage.setItem('visual-quality', q)
      setQuality(q)
      window.dispatchEvent(new Event('visual-quality-change'))
    },
    light,
    reduced: !!reduced || !enabled,
    animate: visible && !reduced && enabled,
    particles: light ? 10 : 24,
  }
}
