import { hall } from './layout'
import { createDanceRhythm } from './rhythm'

type ListenerPosition = { x: number, z: number }
export type StereoLevels = [left: number, right: number]

function ambienceUnavailable(error: unknown) {
  console.warn('Crowd Ambience unavailable', error)
  return undefined
}

function connectHallSound(context: AudioContext, source: MediaElementAudioSourceNode, listener: ListenerPosition,
  ambience: AudioBuffer | undefined) {
  const { speakers, halfLength } = hall
  function volume() {
    const distance = Math.hypot(Math.abs(listener.x) - speakers.x, listener.z - speakers.z)
    return 1 - 0.2 * Math.min(1, distance / (halfLength - speakers.z))
  }

  // Apply the same attenuation to both channels so walking never pans the recording.
  const output = context.createGain()
  let target = volume()
  output.gain.value = target
  output.connect(context.destination)
  const direct = context.createGain()
  direct.gain.value = 0.9
  source.connect(direct).connect(output)

  // Two soft early reflections. Keep the direct sound dominant even at full volume.
  const walls = context.createBiquadFilter()
  walls.type = 'lowpass'
  walls.frequency.value = 3500
  source.connect(walls)
  for (const [seconds, strength] of [[0.021, 0.055], [0.043, 0.035]]) {
    const delay = context.createDelay()
    delay.delayTime.value = seconds
    const reflection = context.createGain()
    reflection.gain.value = strength
    walls.connect(delay).connect(reflection).connect(output)
  }

  // One continuous loop across Track changes. Keep it out of the meters,
  // Music-Reactive Lighting and the rhythm driving the Students.
  const crowd = context.createGain()
  crowd.gain.value = 0
  crowd.connect(output)
  if (ambience) {
    const voices = context.createBufferSource()
    voices.buffer = ambience
    voices.loop = true
    voices.connect(crowd)
    voices.start()
  }

  const audio = source.mediaElement
  function mixCrowd(level: number) {
    // The loop averages about -22 dBFS. Follow quiet passages and cap loud ones.
    const silent = document.hidden || audio.paused || audio.muted
    const gain = silent ? 0 : Math.min(0.15 * level, 0.1 * audio.volume)
    crowd.gain.setTargetAtTime(gain, context.currentTime, gain ? 0.08 : 0.025)
  }
  // Animation frames can stop in the background while the audio graph keeps playing.
  const fadeCrowd = () => mixCrowd(0)
  document.addEventListener('visibilitychange', fadeCrowd)
  audio.addEventListener('pause', fadeCrowd)
  audio.addEventListener('emptied', fadeCrowd)
  audio.addEventListener('volumechange', () => {
    if (audio.muted || !audio.volume) fadeCrowd()
  })

  return (level: number) => {
    mixCrowd(level)
    const next = volume()
    if (next === target) return
    target = next
    output.gain.setTargetAtTime(target, context.currentTime, 0.06)
  }
}

export async function setupMusic(audio: HTMLAudioElement, listener: ListenerPosition) {
  const ambience = await fetch(new URL('./crowd.mp3', import.meta.url))
    .then(response => response.arrayBuffer())
    .then(bytes => new OfflineAudioContext(2, 1, 44100).decodeAudioData(bytes))
    .catch(ambienceUnavailable)
  let updateSound: ((level: number) => void) | undefined
  const meters: AnalyserNode[] = []
  const channels: StereoLevels = [0, 0]
  const samples = new Float32Array(4096)
  let bassBins = new Float32Array(0)
  // Track changes reuse the audio element and its audio graph.
  audio.addEventListener('playing', async () => {
    if (!window.AudioContext) return
    const context = new AudioContext()
    await context.resume()
    const source = context.createMediaElementSource(audio)
    updateSound = connectHallSound(context, source, listener, ambience)
    // Measure before room attenuation. Opposite phases must not cancel the light.
    const stereo = context.createChannelSplitter(2)
    source.connect(stereo)
    bassBins = new Float32Array(Math.ceil(160 * samples.length / context.sampleRate))
    for (const channel of [0, 1]) {
      const meter = context.createAnalyser()
      meter.fftSize = samples.length
      meter.smoothingTimeConstant = 0
      stereo.connect(meter, channel)
      meters.push(meter)
    }
  }, { once: true })

  let level = 0
  let recentBass = 0
  let beat = 0
  const rhythm = createDanceRhythm()
  audio.addEventListener('loadstart', rhythm.reset)
  audio.addEventListener('seeking', rhythm.reset)
  return (deltaSeconds: number, studentsPresent: boolean) => {
    let bassPower = 0
    for (const [channel, meter] of meters.entries()) {
      meter.getFloatTimeDomainData(samples)
      let sum = 0
      for (const sample of samples) sum += sample * sample
      channels[channel] = Math.sqrt(sum / samples.length)
      meter.getFloatFrequencyData(bassBins)
      let low = 0
      for (let i = 1; i < bassBins.length; i++) low += 10 ** (bassBins[i] / 10)
      bassPower = Math.max(bassPower, low)
    }
    const target = Math.min(1, 3 * Math.max(channels[0], channels[1]))
    const transient = (target - level * 1.3) / (level + 0.08)
    const response = target > level ? 0.035 : 0.18
    level += (target - level) * (1 - Math.exp(-deltaSeconds / response))
    updateSound?.(studentsPresent ? level : 0)
    // Accent a rise above the recent bass, then fade even if the note continues.
    const bass = Math.sqrt(bassPower)
    const attack = (bass - 1.2 * recentBass - 0.005) / (0.035 + recentBass)
    recentBass += (bass - recentBass) * (1 - Math.exp(-deltaSeconds / 0.16))
    beat = Math.max(beat * Math.exp(-deltaSeconds / 0.15), Math.min(1, attack))
    // Use the unfiltered onset, not the fading lamp envelope. A sharp rise
    // across the whole spectrum also works on Tracks with little bass.
    const onset = Math.min(1, Math.max(0, attack, transient))
    // MediaElementAudioSource includes the volume slider. A quieter listening
    // level should not turn a fast Track into a slow shuffle.
    const danceLevel = audio.paused || !audio.volume ? 0 : Math.min(1, level / audio.volume)
    const dance = rhythm.update(deltaSeconds, audio.currentTime, onset, danceLevel)
    return { level, beat, channels, dance }
  }
}
