import { Euler, MathUtils, Quaternion, Vector3, type Object3D } from 'three'
import { dancingLeg } from './footwork'
import { joint } from './joint'
import type { DanceRhythm } from './rhythm'
import type { Student } from './students'

const { sin, cos, PI } = Math
const { smoothstep } = MathUtils
const standing = { dancing: 1, walking: 0, stride: 0, seated: 0, pivot: 0, turning: 0 }

// During the support half of a stride the shoe travels backwards at the
// exact speed of the root. Lift it on the way forward.
function walkStep(phase: number) {
  if (phase < 0.5) return { forward: 0.25 - phase, lift: 0 }
  const t = (phase - 0.5) * 2
  return { forward: -0.25 + 0.5 * smoothstep(t, 0, 1), lift: 0.084 * sin(PI * t) ** 2 }
}

// The three phrases use different footwork. Crossfade over two beats, with
// staggered changes and a different favourite move for each Student.
const sequence = [0, 1, 2, 0, 2, 1, 0, 1]
function mixMoves(beat: number, index: number) {
  const length = 8 + 4 * (index % 3)
  const offset = beat + (index * 6) % length
  const phrase = Math.floor(offset / length)
  const blend = smoothstep(offset % length, 0, 2)
  const previous = (sequence[phrase % sequence.length] + index) % 3
  const next = (sequence[(phrase + 1) % sequence.length] + index) % 3
  const weight = (move: number) => (previous === move ? 1 - blend : 0) + (next === move ? blend : 0)
  return { groove: weight(0), step: weight(1), rock: weight(2) }
}

// Choose the next footprint at takeoff. A change in volume or dance style
// should never drag a planted shoe across the floor.
function steps(sign: number) {
  let last = -1
  let x = 0, z = 0, fromX = 0, fromZ = 0, height = 0
  return (beat: number, drive: number, { groove, step, rock }: ReturnType<typeof mixMoves>) => {
    const time = beat + (sign === 1 ? 0.8 : 2.8)
    const count = Math.floor(time)
    if (count !== last) {
      last = count
      fromX = x
      fromZ = z
      const phase = count % 4
      // On the intervening beat, either bring the trailing foot in or
      // bring the leading foot back. Keep the other foot planted.
      const returning = rock > step ? 1 : 3
      if (phase === 0 || phase === returning) {
        x = drive * (0.035 * groove + step * (phase === 3 ? -0.115 : 0.09))
        z = phase === 0 ? drive * rock * 0.19 : 0
      }
      height = Math.min(0.065, Math.hypot(x - fromX, z - fromZ) * 0.35)
    }
    const flight = Math.min(1, (time - count) / 0.78)
    const t = smoothstep(flight, 0, 1)
    return {
      out: fromX + t * (x - fromX),
      forward: fromZ + t * (z - fromZ),
      lift: height * sin(PI * flight) ** 2,
    }
  }
}

export function studentDance(root: Object3D, index: number) {
  const hips = root.getObjectByName('mixamorigHips')!
  const neutral = hips.position.clone()
  const scale = hips.parent!.getWorldScale(new Vector3()).y
  const seatedDrop = neutral.y - (0.65 + 0.14 * (scale - 1)) / scale
  const rest = hips.quaternion.clone()
  const angles = new Euler()
  const pelvis = new Quaternion()
  const rotate = (name: string) => joint(root, 'mixamorig' + name)
  const spine = rotate('Spine1')
  const chest = rotate('Spine2')
  const head = rotate('Head')
  const sides = ['Left', 'Right'].map(side => {
    const sign = side === 'Left' ? 1 : -1
    for (const finger of ['Index', 'Middle', 'Ring', 'Pinky']) {
      const knuckle = rotate(side + 'Hand' + finger + '1')
      const middle = rotate(side + 'Hand' + finger + '2')
      knuckle(0, -sign * 0.26, -sign * 0.36)
      middle(0, -sign * 0.38, -sign * 0.48)
    }
    return {
      sign, leg: dancingLeg(hips, side, sign), footprint: steps(sign),
      shoulder: rotate(side + 'Shoulder'), arm: rotate(side + 'Arm'),
      elbow: rotate(side + 'ForeArm'), wrist: rotate(side + 'Hand'),
    }
  })

  const seed = 2.4 * index
  const lead = index % 4
  const delay = 0.04 + 0.07 * sin(seed)
  const range = 0.92 + 0.08 * cos(seed)

  return (seconds: number, { beats, energy, accent, pace = 0 }: DanceRhythm,
    motion: Pick<Student, keyof typeof standing> = standing) => {
    const { dancing, walking, stride, seated } = motion
    const gait = 2 * PI * stride
    const sway = walking * sin(gait)
    const rise = walking * (0.5 + 0.5 * cos(gait * 2))
    const folding = sin(PI * seated)
    const swivel = motion.turning * (1 - walking) * (1 - seated)
    const pivot = motion.pivot * 2 * PI
    // Look first, then settle onto one side. Leave a pause between glances.
    const interval = 4.7 + 0.7 * cos(seed)
    const time = seconds + index * 1.73
    const phase = time % interval
    const side = Math.floor(time / interval) % 2 ? -1 : 1
    const glance = seated * side * smoothstep(phase, 0, 0.65) * (1 - smoothstep(phase, 1.8, 2.55))
    const settle = seated * smoothstep(phase, 0.3, 1.3) * (1 - smoothstep(phase, 2.6, 3.85))
    const restLean = seated * (0.02 + 0.05 * cos(seed)) + 0.17 * settle
    const beat = beats + lead + 4 - delay
    const moves = mixMoves(beat, index)
    const { groove, step, rock } = moves
    const slow = PI * beat / 2
    const pulse = PI * beat
    const breath = sin(1.63 * seconds + seed)
    const drive = dancing * range * energy * (1.55 - 0.55 * energy) * (0.9 + 0.1 * sin(0.53 * beat + seed))
    const intensity = drive * pace
    const bounce = 0.5 + 0.5 * cos(2 * pulse - 0.52)
    const weight = groove * cos(pulse - 0.32) + step * sin(slow + 0.2) - rock * cos(slow - 0.2)
    const twist = drive * (groove * sin(pulse - 0.6) + step * cos(slow) + rock * cos(slow + 0.25))
    const shift = drive * weight
    const dip = drive * (0.014 + (0.053 + 0.038 * pace) * bounce + 0.02 * accent)
    const lean = drive * (rock * 0.057 * cos(pulse - 0.45) - 0.022 * bounce)

    hips.position.copy(neutral)
    hips.position.x += (0.083 + 0.067 * step + 0.02 * pace) * shift + 0.011 * breath + 0.034 * sway
    hips.position.z += lean + 0.037 * rock * drive
    pelvis.setFromEuler(angles.set(0.025 * drive, -(0.17 + 0.07 * pace) * twist - 0.1 * walking * cos(gait), 0.067 * shift))
    hips.quaternion.copy(pelvis).multiply(rest)
    let drop = MathUtils.lerp(0.012 + dip + 0.002 * breath + 0.041 * rise, seatedDrop, seated)
    for (const { sign, leg, footprint } of sides) {
      const { out, forward, lift } = footprint(beat, drive * (1 + 0.16 * pace), moves)
      const heel = groove * Math.max(0, -weight * sign) ** 2
      const foot = walkStep((stride + (sign === 1 ? 0 : 0.5)) % 1)
      // Step around the supporting foot during a turn, even at the chair.
      const pivotLift = 0.052 * Math.abs(swivel) * Math.max(0, -sign * sin(pivot)) ** 2
      const seatReach = seated * (0.415 + sign * 0.056 * sin(seed))
      const strideZ = foot.forward * walking - 0.065 * swivel * cos(pivot)
      const limit = leg.plant(pelvis, out * dancing - 0.05 * walking,
        forward * dancing + (strideZ + seatReach) / scale,
        Math.max(lift * dancing + foot.lift * walking, pivotLift), drive * (0.18 + 0.08 * pace) * heel)
      drop = Math.max(drop, -limit)
    }
    hips.position.y -= drop
    for (const { leg } of sides) leg.solve(pelvis, drop)

    // Let the ribs follow the hips and the head settle a little later.
    const roll = drive * sin(pulse - 0.68)
    spine(0.045 + dip * 1.15 + lean + 0.39 * folding + restLean,
      (0.28 + 0.11 * pace) * twist + 0.19 * walking * cos(gait) + 0.11 * swivel + 0.12 * side * settle,
      -0.18 * shift + 0.05 * roll - 0.09 * side * settle)
    chest(0.014 * breath + 0.04 * drive * sin(pulse), 0.18 * twist + (0.1 + 0.08 * pace) * roll, -0.1 * roll)
    head(-0.045 + (0.075 * drive + 0.04 * intensity) * cos(2 * pulse - 1.22) - restLean - 0.14 * folding + 0.08 * seated * energy * bounce,
      -0.12 * twist + 0.14 * sin(seconds * 0.71 + seed) + 0.31 * motion.turning + 0.5 * glance,
      0.04 * shift + 0.05 * roll)

    for (const { sign, shoulder, arm, elbow, wrist } of sides) {
      const swing = sign * sin(pulse - 0.86)
      const reach = sign * cos(slow - 0.37)
      const raise = smoothstep(sign * sin(beat * (0.34 + 0.06 * cos(seed)) + seed), 0.48 - 0.22 * pace, 0.95)
      const open = step * (0.42 + 0.38 * reach) + groove * (0.21 + 0.17 * swing) + rock * 0.14
      const pump = rock * (0.2 - 0.58 * reach) + groove * (0.12 + 0.34 * swing) + step * 0.24 * swing
      shoulder(0, -sign * 0.14 * twist, sign * drive * ((0.14 + 0.1 * pace) * swing + 0.25 * raise))
      arm(0.09 - drive * (0.06 + pump + 0.84 * raise + 0.24 * pace * swing) + sign * 0.36 * walking * cos(gait)
        - 0.27 * seated - 0.35 * folding, -sign * 0.18 * drive,
        sign * (-0.39 + drive * (open - 0.06 + 1.18 * raise + 0.17 * pace) - 0.14 * seated))
      const curl = groove * 0.98 + step * 0.5 + rock * (0.63 - 0.26 * reach)
      const lap = seated * (0.36 + 0.29 * cos(seed + sign * 0.52))
      const gesture = sign === side ? settle : 0
      elbow(0.22 - drive * (curl - 0.1 + 0.55 * raise + sign * (0.28 + 0.15 * pace) * sin(pulse - 1.1))
        - 0.23 * walking - 0.07 * seated - 0.51 * gesture, -sign * (0.15 + drive * (0.4 + 0.17 * swing) + lap))
      wrist(0.19 * drive * sin(pulse - 1.45) - 0.18 * seated, sign * 0.24 * gesture, sign * 0.21 * drive * cos(slow - 0.92))
    }
  }
}
