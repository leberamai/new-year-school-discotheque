import { Group, MathUtils, Vector3, type PerspectiveCamera } from 'three'
import { chairClearance, eyeHeight, hall, playerRadius, type Seat } from './layout'
import { lookForChair, sitDown, standUp, type Footprint } from './seating'
import type { Student } from './students'
import { footprint } from './student-life'

const speed = 2.4
const quickSpeed = 3.6
const acceleration = 12 // m/s²
const sensitivity = 0.003

export function setupWalk(canvas: HTMLCanvasElement, camera: PerspectiveCamera, onMenu: (dj: boolean) => void, students: Student[]) {
  const roundObstacles = () => [{ x: 0, z: 0, radius: hall.treeRadius }, ...students.map(footprint)]
  function availableChair() {
    const occupied = new Set(students.flatMap(s => s.seat ? [s.seat] : []))
    return lookForChair(camera, occupied, roundObstacles())
  }
  camera.rotation.reorder('YXZ')
  // Move only the view sideways. Walking, seating and sound keep the Player's position.
  const cameraRig = new Group()
  cameraRig.add(camera)
  const danceRight = new Vector3()
  const keys = new Set<string>()
  const velocity = new Vector3()
  const velocityDelta = new Vector3()
  const step = new Vector3()
  const up = new Vector3(0, 1, 0)

  let active = false
  let bobEnabled = true
  let dancing = false
  let dancePhase = 0
  let danceBlend = 0
  let energy = 0
  let dip = 0
  let rebound = 0
  let seat: Seat | undefined
  let leaving: Seat | undefined
  let seatedYaw = 0
  let transition: ((seconds: number) => boolean) | undefined
  const hint = document.querySelector<HTMLElement>('#chair-hint')!
  const djHint = document.querySelector<HTMLElement>('#dj-hint')!
  function nearOperator() {
    const { x, z } = camera.position
    return Math.hypot(x - hall.operatorSeat.x, z - hall.operatorSeat.z) <= 1.85
  }
  const danceHint = document.querySelector<HTMLElement>('#dance-hint')!
  let danceStarted = 0
  let recheckChair = false
  let watchingChairs = false
  function updateHint() {
    const standing = active && !dancing && !seat && !transition
    watchingChairs = standing && Math.abs(camera.position.x) > 4
    // A backrest can come back into view as the dance settles. Opening the menu cancels this check.
    recheckChair = standing && danceBlend > 0
    hint.hidden = !standing || !availableChair()
    djHint.hidden = !standing || !hint.hidden || !nearOperator()
  }

  window.addEventListener('keydown', event => {
    if (!active) return
    if (event.code === 'Escape') return pause()
    if (event.code === 'KeyQ' && !event.repeat && !seat && !transition) {
      dancing = !dancing
      danceHint.hidden = !dancing
      danceStarted = performance.now()
      // The feet stay planted even when the Player turns to look around.
      if (dancing && danceBlend === 0) danceRight.set(1, 0, 0).applyAxisAngle(up, camera.rotation.y)
      stopWalking()
      updateHint()
      return
    }
    if (dancing) return
    const stepKey = ['KeyW', 'KeyA', 'KeyS', 'KeyD'].includes(event.code)
    if (seat && (event.code === 'KeyE' || stepKey)) {
      if (event.repeat) return
      transition = standUp(camera, seat)
      leaving = seat
      seat = undefined
    } else if (event.code === 'KeyE' && !event.repeat && !transition) {
      seat = availableChair()
      if (!seat && nearOperator()) return pause(true)
      if (seat) {
        stopWalking()
        bob = 0
        danceBlend = 0
        cameraRig.position.set(0, 0, 0)
        camera.rotation.z = 0
        transition = sitDown(camera, seat)
        updateHint()
      }
      return
    }
    if (event.code === 'KeyB' && !event.repeat) bobEnabled = !bobEnabled
    keys.add(event.code)
  })
  window.addEventListener('keyup', event => keys.delete(event.code))
  function stopWalking() {
    keys.clear()
    velocity.set(0, 0, 0)
  }
  window.addEventListener('blur', stopWalking)
  function pause(dj = false) {
    if (!active) return
    active = false
    danceHint.hidden = true
    updateHint()
    stopWalking()
    if (document.pointerLockElement === canvas) document.exitPointerLock()
    onMenu(dj)
  }
  // Some browsers consume Escape themselves while the pointer is locked.
  document.addEventListener('pointerlockchange', () => {
    if (!document.pointerLockElement) pause()
    else if (!active) document.exitPointerLock()
  })
  async function lockPointer() {
    if (!active || document.pointerLockElement) return
    try {
      await canvas.requestPointerLock()
    } catch {
      // Dragging still works if pointer lock is unavailable or was just released.
    }
  }
  canvas.addEventListener('click', lockPointer)

  let turned = false
  canvas.addEventListener('mousemove', event => {
    if (!active || transition) return
    if (document.pointerLockElement !== canvas && !(event.buttons & 1)) return
    const yaw = camera.rotation.y - event.movementX * sensitivity
    camera.rotation.y = seat ? MathUtils.clamp(yaw, seatedYaw - Math.PI / 2, seatedYaw + Math.PI / 2) : yaw
    const pitch = camera.rotation.x - event.movementY * sensitivity
    camera.rotation.x = MathUtils.clamp(pitch, -Math.PI / 2, Math.PI / 2)
    turned = true
  })

  let lastTime = 0
  let fromHeight = eyeHeight
  let targetHeight = eyeHeight
  let height = eyeHeight
  let climbStarted = 0
  let phase = 0
  let bob = 0
  function update(time: number, music: { level: number, beat: number }) {
    if (!active) return false
    const seconds = MathUtils.clamp((time - lastTime) / 1000, 0, 0.1)
    lastTime = time
    if (!danceHint.hidden) {
      const elapsed = time - danceStarted
      danceHint.style.opacity = String(MathUtils.smoothstep(elapsed, 0, 200) * (1 - MathUtils.smoothstep(elapsed, 2400, 3000)))
      danceHint.hidden = elapsed >= 3000
    }
    if (seat || transition) {
      const changed = !!transition || turned
      if (transition) {
        if (transition(seconds)) {
          transition = undefined
          leaving = undefined
          if (seat) seatedYaw = camera.rotation.y
          else height = targetHeight = fromHeight = camera.position.y
          updateHint()
        }
      }
      turned = false
      return changed
    }
    const right = Number(keys.has('KeyD')) - Number(keys.has('KeyA'))
    const forward = Number(keys.has('KeyW')) - Number(keys.has('KeyS'))
    const walking = right || forward || velocity.lengthSq() > 0
    let distance = 0
    if (walking) {
      // Only yaw affects walking. Looking up doesn't send the player into the ceiling.
      const quick = keys.has('ShiftLeft') || keys.has('ShiftRight')
      velocityDelta.set(right, 0, -forward).normalize().applyAxisAngle(up, camera.rotation.y)
      velocityDelta.multiplyScalar(quick ? quickSpeed : speed).sub(velocity)
      velocityDelta.clampLength(0, acceleration * seconds)
      // Integrate the ramp, then coast if we reached the target partway through this frame.
      const rampTime = velocityDelta.length() / acceleration
      step.copy(velocity).multiplyScalar(seconds).addScaledVector(velocityDelta, seconds - rampTime / 2)
      velocity.add(velocityDelta)
      const { x, z } = camera.position
      // A long frame must not carry us past the centre of a thin handrail.
      const parts = Math.max(1, Math.ceil(step.length() / playerRadius))
      step.divideScalar(parts)
      const bodies = roundObstacles()
      for (let i = 0; i < parts; i++) move(camera.position, step, velocity, bodies)
      distance = Math.hypot(camera.position.x - x, camera.position.z - z)
      const nextHeight = eyeHeight + rearRiserHeight(camera.position)
      if (nextHeight !== targetHeight) {
        fromHeight = height
        targetHeight = nextHeight
        climbStarted = time
      }
    }
    const changed = walking || turned || height !== targetHeight || bob !== 0 || dancing || danceBlend > 0
    if (changed) {
      // Finish each rise before the next tier, even at a quick pace.
      const progress = MathUtils.smoothstep(time - climbStarted, 0, 300)
      height = MathUtils.lerp(fromHeight, targetHeight, progress)

      // Use actual ground travel so pushing against a wall doesn't bob the camera.
      phase += distance * 2 * Math.PI / 1.3
      const offset = bobEnabled && distance > 0 ? 0.016 * Math.sin(phase) : 0
      bob = MathUtils.damp(bob, offset, 22, seconds)
      if (!offset && Math.abs(bob) < 0.0001) bob = 0
      // Apply the sway from the standing pose each frame, leaving mouse yaw and pitch alone.
      danceBlend = MathUtils.clamp(danceBlend + (dancing ? 1 : -1) * seconds / 0.3, 0, 1)
      const blend = MathUtils.smoothstep(danceBlend, 0, 1)
      energy = MathUtils.damp(energy, music.level, 6, seconds)
      dancePhase = blend ? dancePhase + seconds * Math.PI * (1 + 0.8 * energy) : 0
      // The slower response lifts the camera back up just after each bass attack.
      dip = MathUtils.damp(dip, music.beat, 15, seconds)
      rebound = MathUtils.damp(rebound, music.beat, 5, seconds)
      const accent = 0.065 * rebound - 0.075 * dip
      const sway = blend * Math.sin(dancePhase)
      const bounce = (0.021 + 0.045 * energy) * Math.cos(2 * dancePhase)
      cameraRig.position.copy(danceRight).multiplyScalar(-sway * (0.03 + 0.02 * energy))
      camera.rotation.z = sway * (0.011 + 0.013 * energy + 0.008 * dip)
      camera.position.y = height + stageHeight(camera.position.z) + bob + blend * (bounce + accent)
      if (walking || turned || recheckChair) updateHint()
    }
    turned = false
    return changed
  }
  function resume() {
    active = true
    turned = false
    lastTime = performance.now()
    if (nearOperator()) updateHint()
    void lockPointer()
  }
  return {
    resume, update, cameraRig,
    get seat() { return seat ?? leaving },
    refreshChair() {
      // Keep the menu return clear until the Player moves or turns again.
      if (watchingChairs) updateHint()
    },
  }
}

const { chairs, rearRiser, desk, stage, speakers, piano } = hall
const stairDepth = stage.steps * stage.tread
const besideStairs = hall.halfWidth - stage.stairHalfWidth

// Expand each footprint by the player's radius so we only need to check the centre.
function obstacle(x: number, z: number, width: number, depth: number) {
  return {
    x, halfWidth: width / 2 + playerRadius,
    start: z - depth / 2 - playerRadius, end: z + depth / 2 + playerRadius,
  }
}

const obstacles = [
  obstacle(piano.x, piano.z, piano.width, piano.depth),
  ...[-1, 1].flatMap(side => [
    // The deck extends to the walls, but the two treads stop short of them.
    obstacle(side * (stage.stairHalfWidth + besideStairs / 2), stage.front + stairDepth / 2, besideStairs, stairDepth),
    obstacle(side * speakers.x, speakers.z, speakers.width, speakers.depth),
    ...stage.curtains.map(({ x, z, width }) => obstacle(side * x, z, width, 2 * stage.foldDepth)),
  ]),
  {
    x: desk.x, halfWidth: desk.width / 2 + playerRadius,
    start: desk.z - desk.depth / 2 - playerRadius, end: hall.halfLength,
  },
  // The gaps between seats are too narrow to enter. Slide along one solid row.
  ...chairs.rows.map(row => {
    const first = row[0]
    const last = row[row.length - 1]
    const onRiser = first.yaw === 0
    const edge = chairs.width / 2 + playerRadius
    const endClearance = onRiser ? chairClearance : edge
    return {
      x: (first.x + last.x) / 2,
      halfWidth: onRiser ? Math.abs(last.x - first.x) / 2 + edge : chairClearance,
      start: first.z - endClearance,
      end: last.z + endClearance,
    }
  }),
  ...rearRiser.railXs.map(x => ({
    x, halfWidth: rearRiser.railWidth / 2 + playerRadius,
    start: rearRiser.startZ - rearRiser.railWidth / 2 - playerRadius,
    end: hall.halfLength,
  })),
]

function move(position: Vector3, step: Vector3, velocity: Vector3, roundObstacles: Footprint[]) {
  const previousZ = position.z
  position.add(step)
  const { x: requestedX, z: requestedZ } = position
  // Stop only the component that crossed an edge. Keep moving along the other axis.
  for (const { x, halfWidth, start, end } of obstacles) {
    if (position.x <= x - halfWidth || position.x >= x + halfWidth) continue
    if (position.z <= start || position.z >= end) continue
    if (previousZ <= start) position.z = start
    else if (previousZ >= end) position.z = end
    else position.x = x + Math.sign(position.x - x) * halfWidth
  }
  const { halfLength, halfWidth } = hall
  const limit = halfWidth - playerRadius
  position.x = MathUtils.clamp(position.x, -limit, limit)
  position.z = MathUtils.clamp(position.z, stage.backdrop + stage.foldDepth + playerRadius, halfLength - playerRadius)
  // Don't store momentum into a blocked surface. Keep the component along it.
  if (position.x !== requestedX) velocity.x = 0
  if (position.z !== requestedZ) velocity.z = 0
  for (const { x, z, radius } of roundObstacles) {
    const distance = Math.hypot(position.x - x, position.z - z)
    if (distance >= radius + playerRadius) continue
    const nx = (position.x - x) / distance
    const nz = (position.z - z) / distance
    const inward = Math.min(0, velocity.x * nx + velocity.z * nz)
    velocity.x -= inward * nx
    velocity.z -= inward * nz
    position.x = x + nx * (radius + playerRadius)
    position.z = z + nz * (radius + playerRadius)
  }
}

// The narrow treads can pass faster than a timed transition. Ease across each
// edge by distance so stopping or reversing on the stairs works at either pace.
function stageHeight(z: number) {
  const { front, tread, steps, height } = stage
  const progress = (front - z) / tread + steps + 0.5
  if (progress <= 0) return 0
  if (progress >= steps + 1) return height
  const completed = Math.floor(progress)
  return (completed + MathUtils.smoothstep(progress - completed, 0, 1)) * height / (steps + 1)
}

function rearRiserHeight(position: Vector3) {
  if (Math.abs(position.x) >= rearRiser.halfWidth) return 0
  const tier = Math.ceil((position.z - rearRiser.startZ) / rearRiser.tierDepth)
  return MathUtils.clamp(tier, 0, rearRiser.tiers) * rearRiser.rise
}
