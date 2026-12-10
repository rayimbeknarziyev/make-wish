let audio: AudioContext | null = null
export async function unlockAudio() {
  try {
    audio ??= new AudioContext()
    await audio.resume()
  } catch {
    /* Audio is optional on restricted devices. */
  }
}
export function playCelebrationChime() {
  if (
    !audio ||
    audio.state !== 'running' ||
    localStorage.getItem('sound-effects-muted') === 'true'
  )
    return
  const context = audio
  for (const [index, frequency] of [523.25, 659.25, 783.99, 1046.5].entries()) {
    const oscillator = context.createOscillator(),
      gain = context.createGain()
    const start = context.currentTime + index * 0.16
    oscillator.frequency.value = frequency
    gain.gain.setValueAtTime(0, start)
    gain.gain.linearRampToValueAtTime(0.055, start + 0.02)
    gain.gain.exponentialRampToValueAtTime(0.001, start + 0.8)
    oscillator.connect(gain)
    gain.connect(context.destination)
    oscillator.start(start)
    oscillator.stop(start + 0.9)
  }
}

/** Original synthesized cues: no downloaded recordings and no audio before unlock. */
export function playMagicSound(
  kind:
    'portal' | 'cloud' | 'snow' | 'entrance' | 'candy' | 'santa' | 'dialogue',
) {
  if (
    !audio ||
    audio.state !== 'running' ||
    document.hidden ||
    localStorage.getItem('sound-effects-muted') === 'true'
  )
    return
  const notes: Record<typeof kind, number[]> = {
    portal: [261.63, 392, 523.25, 783.99],
    cloud: [293.66, 440, 587.33],
    snow: [1046.5, 1318.51, 1567.98],
    entrance: [392, 493.88, 587.33],
    candy: [783.99, 1046.5, 1318.51],
    santa: [261.63, 329.63, 392, 523.25],
    dialogue: [880],
  }
  const context = audio
  notes[kind].forEach((frequency, index) => {
    const oscillator = context.createOscillator(),
      gain = context.createGain()
    const start = context.currentTime + index * 0.12
    oscillator.type = kind === 'cloud' ? 'sine' : 'triangle'
    oscillator.frequency.setValueAtTime(frequency, start)
    if (kind === 'portal')
      oscillator.frequency.exponentialRampToValueAtTime(
        frequency * 1.5,
        start + 0.4,
      )
    gain.gain.setValueAtTime(0, start)
    gain.gain.linearRampToValueAtTime(
      kind === 'dialogue' ? 0.008 : 0.025,
      start + 0.025,
    )
    gain.gain.exponentialRampToValueAtTime(
      0.001,
      start + (kind === 'dialogue' ? 0.12 : 0.65),
    )
    oscillator.connect(gain)
    gain.connect(context.destination)
    oscillator.start(start)
    oscillator.stop(start + 0.7)
    oscillator.onended = () => {
      oscillator.disconnect()
      gain.disconnect()
    }
  })
}
