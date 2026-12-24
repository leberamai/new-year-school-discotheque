import { Box3, MathUtils, Ray, Vector3, type PerspectiveCamera } from 'three'
import { chairClearance, eyeHeight, hall, seatedEyeHeight } from './layout'

const { chairs } = hall

export function lookForChair(camera: PerspectiveCamera) {
  const gaze = new Ray(camera.position, camera.getWorldDirection(new Vector3()))
  const bounds = new Box3()
  const hit = new Vector3()
  let nearest = Infinity
  let nearby = false
  let seat: Vector3 | undefined
  for (const { x, firstZ, count } of chairs.rows) {
    const dx = x - camera.position.x
    if (Math.abs(dx) > 1.5) continue
    // At the end of a row only the first chair on that side is reachable.
    const besideRow = Math.abs(camera.position.x) > Math.abs(x) - chairClearance
    const end = camera.position.z < firstZ ? 0 : count - 1
    for (let i = 0; i < count; i++) {
      if (besideRow && i !== end) continue
      const z = firstZ + i * chairs.spacing
      const dz = z - camera.position.z
      const distanceXZ = Math.hypot(dx, dz)
      if (distanceXZ > 1.5) continue
      // Guide the Player towards a nearby seat before they look down at it.
      if (dx * gaze.direction.x + dz * gaze.direction.z > distanceXZ * 0.6) nearby = true
      const halfDepth = chairs.depth / 2
      const halfWidth = chairs.width / 2
      bounds.min.set(x - halfDepth, chairs.seatHeight - 0.08, z - halfWidth)
      bounds.max.set(x + halfDepth, chairs.seatHeight, z + halfWidth)
      if (!gaze.intersectBox(bounds, hit)) {
        const backX = x + Math.sign(x) * (halfDepth - 0.02)
        bounds.min.set(backX - 0.05, chairs.seatHeight, z - halfWidth)
        bounds.max.set(backX + 0.05, chairs.backHeight, z + halfWidth)
        if (!gaze.intersectBox(bounds, hit)) continue
      }
      const distance = hit.distanceTo(camera.position)
      if (distance < nearest) {
        nearest = distance
        seat = new Vector3(x, seatedEyeHeight, z)
      }
    }
  }
  return { seat, nearby }
}

export function standUp(camera: PerspectiveCamera, seat: Vector3) {
  // The aisle in front of each row is clear. Stop at its walking collision boundary.
  const x = seat.x - Math.sign(seat.x) * chairClearance
  return changePose(camera, new Vector3(x, eyeHeight, seat.z), camera.rotation.y, camera.rotation.x)
}

export function sitDown(camera: PerspectiveCamera, seat: Vector3) {
  return changePose(camera, seat, Math.sign(seat.x) * Math.PI / 2, 0)
}

function changePose(camera: PerspectiveCamera, target: Vector3, targetYaw: number, targetPitch: number) {
  const start = camera.position.clone()
  const { x: pitch, y: yaw } = camera.rotation
  const turn = targetYaw - yaw
  const shortestTurn = Math.atan2(Math.sin(turn), Math.cos(turn))
  const approachAlongRow = Math.abs(start.z - target.z) > chairs.width / 2
  let elapsed = 0
  return (seconds: number) => {
    elapsed += seconds
    const progress = MathUtils.smoothstep(elapsed, 0, 0.55)
    camera.position.lerpVectors(start, target, progress)
    if (approachAlongRow) {
      // Line up in the aisle before moving sideways onto the cushion.
      camera.position.z = MathUtils.lerp(start.z, target.z, MathUtils.smoothstep(elapsed, 0, 0.25))
      camera.position.x = MathUtils.lerp(start.x, target.x, MathUtils.smoothstep(elapsed, 0.25, 0.55))
    }
    camera.rotation.y = yaw + shortestTurn * progress
    camera.rotation.x = MathUtils.lerp(pitch, targetPitch, progress)
    return progress === 1
  }
}
