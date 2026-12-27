import { Box3, MathUtils, Ray, Vector3, type PerspectiveCamera } from 'three'
import { chairClearance, eyeHeight, hall, seatedEyeHeight, type Seat } from './layout'

const { chairs, rearRiser, desk } = hall
const halfDepth = chairs.depth / 2
const halfWidth = chairs.width / 2
const cushion = new Box3(
  new Vector3(-halfWidth, chairs.seatHeight - 0.08, -halfDepth),
  new Vector3(halfWidth, chairs.seatHeight, halfDepth),
)
const backrest = new Box3(
  new Vector3(-0.84 * halfWidth, chairs.seatHeight + 0.06, halfDepth - 0.08),
  new Vector3(0.84 * halfWidth, chairs.backHeight, halfDepth),
)
const up = new Vector3(0, 1, 0)

export function lookForChair(camera: PerspectiveCamera, occupied: ReadonlySet<Seat>) {
  const { x, z } = camera.position
  const direction = camera.getWorldDirection(new Vector3())
  const gaze = new Ray()
  const hit = new Vector3()
  let nearest = Infinity
  let seat: Seat | undefined
  for (const row of chairs.rows) {
    const first = row[0]
    const onRiser = first.yaw === 0
    // The rail and the backs of the previous row block access from behind.
    if (onRiser && (Math.abs(x) >= rearRiser.halfWidth || z > first.z)) continue
    // Approach the last row from either side of the operator's table.
    if (first.y === desk.y && Math.abs(x - desk.x) < desk.width / 2) continue
    const besideRow = onRiser ? z > first.z - chairClearance : Math.abs(x) > Math.abs(first.x) - chairClearance
    const end = onRiser || z < first.z ? first : row[row.length - 1]
    for (const chair of row) {
      if (besideRow && chair !== end) continue
      if (Math.hypot(chair.x - x, chair.z - z) > 1.5) continue
      // Cast in chair coordinates so every row uses the same padded surfaces.
      gaze.origin.set(x - chair.x, camera.position.y - chair.y, z - chair.z).applyAxisAngle(up, -chair.yaw)
      gaze.direction.copy(direction).applyAxisAngle(up, -chair.yaw)
      if (!gaze.intersectBox(cushion, hit) && !gaze.intersectBox(backrest, hit)) continue
      const distance = hit.distanceTo(gaze.origin)
      if (distance < nearest) {
        nearest = distance
        seat = chair
      }
    }
  }
  // An occupied cushion still occludes any free seat behind it.
  return seat && occupied.has(seat) ? undefined : seat
}

export function standUp(camera: PerspectiveCamera, seat: Seat) {
  const target = new Vector3(seat.x, seat.y + eyeHeight, seat.z)
  if (seat.yaw === 0) target.z -= chairClearance
  else target.x -= Math.sign(seat.x) * chairClearance
  return changePose(camera, target, camera.rotation.y, camera.rotation.x, seat)
}

export function sitDown(camera: PerspectiveCamera, seat: Seat) {
  const target = new Vector3(seat.x, seat.y + seatedEyeHeight, seat.z)
  return changePose(camera, target, seat.yaw, 0, seat)
}

function changePose(camera: PerspectiveCamera, target: Vector3, targetYaw: number, targetPitch: number, seat: Seat) {
  const start = camera.position.clone()
  const { x: pitch, y: yaw } = camera.rotation
  const turn = targetYaw - yaw
  const shortestTurn = Math.atan2(Math.sin(turn), Math.cos(turn))
  const along = seat.yaw === 0 ? 'x' : 'z'
  const across = seat.yaw === 0 ? 'z' : 'x'
  const approachAlongRow = Math.abs(start[along] - target[along]) > halfWidth
  let elapsed = 0
  return (seconds: number) => {
    elapsed += seconds
    const progress = MathUtils.smoothstep(elapsed, 0, 0.55)
    camera.position.lerpVectors(start, target, progress)
    if (approachAlongRow) {
      // Line up in the aisle before moving sideways onto the cushion.
      camera.position[along] = MathUtils.lerp(start[along], target[along], MathUtils.smoothstep(elapsed, 0, 0.25))
      camera.position[across] = MathUtils.lerp(start[across], target[across], MathUtils.smoothstep(elapsed, 0.25, 0.55))
    }
    camera.rotation.y = yaw + shortestTurn * progress
    camera.rotation.x = MathUtils.lerp(pitch, targetPitch, progress)
    return progress === 1
  }
}
