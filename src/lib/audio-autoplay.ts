/** Playback preference is independent of the browser's autoplay permission. */
export function audioMuted(key: string) {
  try {
    return localStorage.getItem(key) === 'true'
  } catch {
    return false
  }
}

export function saveAudioMuted(key: string, muted: boolean) {
  try {
    localStorage.setItem(key, String(muted))
  } catch {
    /* Optional persistence. */
  }
}

/** Try immediately, then retry inside trusted desktop/mobile gestures. */
export function resumeAudioWhenAllowed(
  context: AudioContext,
  enabled: () => boolean = () => true,
  onRunning?: () => void,
) {
  let disposed = false
  let running = false
  const update = () => {
    if (disposed) return
    if (context.state !== 'running') {
      running = false
      return
    }
    if (enabled() && !running) {
      running = true
      onRunning?.()
    }
  }
  const retry = () => {
    if (disposed || !enabled() || context.state === 'closed' || document.hidden)
      return
    if (context.state === 'running') {
      update()
      return
    }
    try {
      void context
        .resume()
        .then(update)
        .catch(() => {})
    } catch {
      /* Audio is optional. */
    }
  }
  const events = ['pointerdown', 'pointerup', 'touchend', 'keydown'] as const
  events.forEach((event) =>
    document.addEventListener(event, retry, { capture: true, passive: true }),
  )
  document.addEventListener('visibilitychange', retry)
  context.addEventListener('statechange', update)
  retry()
  return {
    retry,
    dispose() {
      disposed = true
      events.forEach((event) =>
        document.removeEventListener(event, retry, true),
      )
      document.removeEventListener('visibilitychange', retry)
      context.removeEventListener('statechange', update)
    },
  }
}
