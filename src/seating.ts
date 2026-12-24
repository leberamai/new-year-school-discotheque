import { MathUtils, Vector3, type PerspectiveCamera } from 'three'
import { eyeHeight, hall, playerRadius, seatedEyeHeight } from './layout'

const { chairs } = hall

export function chairInView(camera: PerspectiveCamera) {
  const look = camera.getWorldDirection(new Vector3())
  const toChair = new Vector3()
  // Allow some margin around the centre of the view, since there's no crosshair.
  let best = Math.cos(MathUtils.degToRad(18))
  let seat: Vector3 | undefined
  for (const { x, firstZ, count } of chairs.rows) {
    for (let i = 0; i < count; i++) {
      const z = firstZ + i * chairs.spacing
      if (Math.hypot(x - camera.position.x, z - camera.position.z) > 1.5) continue
      const cushion = toChair.set(x, chairs.seatHeight, z).sub(camera.position).normalize().dot(look)
      const backX = x + Math.sign(x) * chairs.depth / 2
      const back = toChair.set(backX, chairs.backHeight - 0.15, z).sub(camera.position).normalize().dot(look)
      const alignment = Math.max(cushion, back)
      if (alignment > best) {
        best = alignment
        seat = new Vector3(x, seatedEyeHeight, z)
      }
    }
  }
  return seat
}

export function standUp(camera: PerspectiveCamera, seat: Vector3) {
  // The aisle in front of each row is clear. Stop at its walking collision boundary.
  const x = seat.x - Math.sign(seat.x) * (chairs.depth / 2 + playerRadius)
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
  let elapsed = 0
  return (seconds: number) => {
    elapsed += seconds
    const progress = MathUtils.smoothstep(elapsed, 0, 0.55)
    camera.position.lerpVectors(start, target, progress)
    camera.rotation.y = yaw + shortestTurn * progress
    camera.rotation.x = MathUtils.lerp(pitch, targetPitch, progress)
    return progress === 1
  }
}
