import type { AdventureState } from '../../types/domain'
import { resumeAudioWhenAllowed } from '../../lib/audio-autoplay'

/** Quiet original score with graceful browser autoplay recovery. */
export function createStoryAudio(
  settings: AdventureState['settings'],
  finale: boolean,
  storm: boolean,
) {
  let context: AudioContext | undefined
  let timer: ReturnType<typeof setInterval> | undefined
  let playback: ReturnType<typeof resumeAudioWhenAllowed> | undefined
  let windy = storm
  try {
    context = new AudioContext()
    const ctx = context
    const note = (
      frequency: number,
      start: number,
      length: number,
      volume: number,
    ) => {
      const oscillator = ctx.createOscillator(),
        gain = ctx.createGain()
      oscillator.type = 'sine'
      oscillator.frequency.value = frequency
      gain.gain.setValueAtTime(0, start)
      gain.gain.linearRampToValueAtTime(volume, start + 0.06)
      gain.gain.exponentialRampToValueAtTime(0.0001, start + length)
      oscillator.connect(gain).connect(ctx.destination)
      oscillator.start(start)
      oscillator.stop(start + length + 0.1)
      oscillator.onended = () => {
        oscillator.disconnect()
        gain.disconnect()
      }
    }
    let step = 0
    const play = () => {
      if (document.hidden || ctx.state !== 'running') return
      const melody = windy
        ? [220, 261.63, 293.66, 329.63]
        : finale
          ? [523.25, 659.25, 783.99, 1046.5, 880, 783.99, 659.25, 783.99]
          : [523.25, 659.25, 783.99, 659.25, 587.33, 698.46, 880, 783.99]
      if (settings.music_enabled) {
        note(melody[step++ % melody.length], ctx.currentTime, 1.7, 0.018)
        if (step % 4 === 1)
          [130.81, 164.81, 196].forEach((f) =>
            note(f, ctx.currentTime, 3, 0.007),
          )
      }
      if (
        settings.sound_effects_enabled &&
        localStorage.getItem('sound-effects-muted') !== 'true'
      ) {
        if (windy) {
          const buffer = ctx.createBuffer(
            1,
            ctx.sampleRate * 1.5,
            ctx.sampleRate,
          )
          const data = buffer.getChannelData(0)
          for (let i = 0; i < data.length; i++) data[i] = Math.random() * 2 - 1
          const wind = ctx.createBufferSource(),
            filter = ctx.createBiquadFilter(),
            gain = ctx.createGain()
          wind.buffer = buffer
          filter.type = 'lowpass'
          filter.frequency.value = 430
          gain.gain.setValueAtTime(0, ctx.currentTime)
          gain.gain.linearRampToValueAtTime(0.025, ctx.currentTime + 0.6)
          gain.gain.linearRampToValueAtTime(0, ctx.currentTime + 1.5)
          wind.connect(filter).connect(gain).connect(ctx.destination)
          wind.start()
          wind.onended = () => {
            wind.disconnect()
            filter.disconnect()
            gain.disconnect()
          }
        } else
          note(finale ? 1567.98 : 1318.51, ctx.currentTime + 0.1, 1.2, 0.01)
      }
    }
    playback = resumeAudioWhenAllowed(ctx, () => !document.hidden, play)
    timer = setInterval(play, 1400)
  } catch {
    /* Subtitles remain available on browsers without Web Audio. */
  }
  return {
    setStorm(value: boolean) {
      windy = value
    },
    stop() {
      playback?.dispose()
      clearInterval(timer)
      if (context && context.state !== 'closed')
        void context.close().catch(() => {})
    },
  }
}
