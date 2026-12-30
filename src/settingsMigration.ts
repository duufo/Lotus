import type { Settings } from './types'

// Theme files and profiles from older clients can carry obsolete UI selectors.
const retired = ['reactBitsUi', 'surfaceStyle', 'glassDepth', 'glassOpacity', 'muAuto', 'muColor', 'muTone', 'muRadius', 'lgBlur', 'lgPerformance']

export function currentSettings<T extends Partial<Settings>>(settings: T): T {
  const clean = { ...settings }
  for (const key of retired) Reflect.deleteProperty(clean, key)
  return clean
}
