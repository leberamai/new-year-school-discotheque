export type DanceRhythm = { beats: number, energy: number, accent: number }

// Compare intervals between nearby attacks. A missed kick or an extra snare
// shouldn't move the whole Dance Floor onto a different tempo.
function estimatePeriod(hits: number[], previous: number) {
  const intervals: number[] = []
  for (let i = 1; i < hits.length; i++) {
    for (let j = i - 1; j >= 0; j--) {
      const gap = hits[i] - hits[j]
      if (gap > 0.94) break
      if (gap >= 0.32) intervals.push(gap)
    }
  }
  let best = 1
  let period = previous
  for (const candidate of intervals) {
    let count = 0, total = 0
    for (const gap of intervals) {
      if (Math.abs(gap - candidate) > 0.055) continue
      total += gap
      count++
    }
    // Prefer the current pulse over a competing half-time interpretation.
    const score = count + 0.8 * Math.exp(-Math.abs(candidate - previous) * 12)
    if (count >= 2 && score > best) {
      best = score
      period = total / count
    }
  }
  return period
}

export function createDanceRhythm() {
  const hits: number[] = []
  let period = 0.55
  let rate = 1 / period
  let correction = 0
  let previousAttack = 0
  let recentPeak = 0
  let beats = 0, energy = 0, accent = 0

  function reset() {
    // Discard timing evidence but keep the current pose across Track changes.
    hits.length = 0
    previousAttack = recentPeak = correction = 0
    period = 0.55
  }

  function update(dt: number, trackTime: number, attack: number, level: number): DanceRhythm {
    const sinceHit = trackTime - (hits.at(-1) ?? -Infinity)
    if (hits.length && sinceHit > 2.4) reset()
    // Softer subdivisions still animate the body, but the strongest repeated
    // accents set the pace. Relax the threshold as the Track gets quieter.
    const threshold = Math.max(0.32, recentPeak * 0.65)
    recentPeak = Math.max(attack, recentPeak * Math.exp(-dt / 2))
    if (attack > threshold && previousAttack <= threshold && sinceHit >= 0.18) {
      hits.push(trackTime)
      if (hits.length > 12) hits.shift()
      period = estimatePeriod(hits, period)
      // Steer towards the nearest beat over several frames. Never snap the pose.
      const error = Math.round(beats) - beats
      if (hits.length < 4 || Math.abs(error) < 0.33 || Math.abs(sinceHit - period) < 0.065) {
        correction = error
      }
    }
    previousAttack = attack
    const ease = (seconds: number) => 1 - Math.exp(-dt / seconds)
    rate += (1 / period - rate) * ease(0.38)
    const adjustment = Math.max(-0.5, Math.min(0.5, 3 * correction))
    beats += dt * (rate + adjustment)
    correction -= dt * adjustment
    accent += (attack - accent) * ease(attack > accent ? 0.07 : 0.23)
    const strength = Math.min(1, level * 1.25 + 0.34 * accent)
    energy += (strength - energy) * ease(strength > energy ? 0.32 : 0.72)
    return { beats, energy, accent }
  }
  return { reset, update }
}
