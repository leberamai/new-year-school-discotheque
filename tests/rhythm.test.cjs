const { test } = require('node:test')
const assert = require('node:assert/strict')
const { createDanceRhythm } = require('../src/rhythm.ts')

// Steady kicks with a missing beat and a softer offbeat between the last two.
function play(clock, bpm, fps = 60) {
  const period = 60 / bpm
  const frames = []
  for (let i = 0; i < fps * 12; i++) {
    const time = i / fps
    const beat = Math.floor(time / period + 1e-8)
    const kick = time - beat * period < 0.09 && beat !== 6
    const offBeat = Math.abs(time - 10.5 * period) < 0.035
    const frame = clock.update(1 / fps, time, kick ? 1 : offBeat ? 0.35 : 0, 0.55)
    frames.push(frame.beats)
  }
  return frames
}

test('Students follow the Track tempo and settle onto the beat at different frame rates', () => {
  for (const [bpm, fps] of [[75, 30], [100, 60], [120, 20], [150, 60]]) {
    const frames = play(createDanceRhythm(), bpm, fps)
    const measured = (frames.at(-1) - frames.at(-1 - 4 * fps)) * 15
    assert.ok(Math.abs(measured - bpm) < 4, `expected ${bpm} BPM, got ${measured}`)
    const hit = frames[10 * fps]
    const phase = hit - 10 * bpm / 60
    assert.ok(Math.abs(phase - Math.round(phase)) < 0.17, 'step landed near the beat')
  }
})

test('switching Tracks preserves the pose clock, learns a new tempo and eases into silence', () => {
  const clock = createDanceRhythm()
  const fast = play(clock, 150)
  clock.reset()
  const slow = play(clock, 80)
  const frames = fast.concat(slow)
  for (let i = 1; i < frames.length; i++) {
    assert.ok(frames[i] >= frames[i - 1] && frames[i] - frames[i - 1] < 0.06)
  }
  assert.ok(Math.abs((slow.at(-1) - slow.at(-241)) * 15 - 80) < 4)
  for (let i = 0; i < 180; i++) clock.update(1 / 60, 12 + i / 60, 0, 0)
  assert.ok(clock.update(1 / 60, 15, 0, 0).energy < 0.03)
})

test('a recurring softer offbeat does not double a slow dance or halve a fast one', () => {
  for (const bpm of [80, 140]) {
    const clock = createDanceRhythm()
    const period = 60 / bpm
    let start, end
    for (let i = 0; i < 60 * 16; i++) {
      const time = i / 60
      const beat = time / period + 1e-8
      const kick = beat % 1 < 0.12
      const offbeat = beat % 2 > 0.5 && beat % 2 < 0.62
      end = clock.update(1 / 60, time, kick ? 1 : offbeat ? 0.43 : 0, 0.55).beats
      if (i === 60 * 8 - 1) start = end
    }
    const measured = (end - start) * 60 / 8
    assert.ok(Math.abs(measured - bpm) < 4, `expected ${bpm} BPM, got ${measured}`)
  }
})
