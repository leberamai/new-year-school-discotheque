import { MathUtils, Vector3, type PerspectiveCamera } from 'three'
import { eyeHeight, hall, playerRadius } from './layout'

const speed = 2.4
const sensitivity = 0.003

export function enableWalk(canvas: HTMLCanvasElement, camera: PerspectiveCamera, render: () => void) {
  camera.rotation.reorder('YXZ')
  const keys = new Set<string>()
  const step = new Vector3()
  const up = new Vector3(0, 1, 0)

  window.addEventListener('keydown', event => keys.add(event.code))
  window.addEventListener('keyup', event => keys.delete(event.code))
  window.addEventListener('blur', () => keys.clear())
  document.addEventListener('pointerlockchange', () => keys.clear())
  canvas.addEventListener('click', async () => {
    if (document.pointerLockElement) return
    try {
      await canvas.requestPointerLock()
    } catch {
      // Dragging still works if pointer lock is unavailable or was just released.
    }
  })

  let turned = false
  canvas.addEventListener('mousemove', event => {
    if (document.pointerLockElement !== canvas && !(event.buttons & 1)) return
    camera.rotation.y -= event.movementX * sensitivity
    const pitch = camera.rotation.x - event.movementY * sensitivity
    camera.rotation.x = MathUtils.clamp(pitch, -Math.PI / 2, Math.PI / 2)
    turned = true
  })

  let lastTime = performance.now()
  let targetHeight = eyeHeight
  function update(time: number) {
    const seconds = Math.min((time - lastTime) / 1000, 0.1)
    lastTime = time
    const right = Number(keys.has('KeyD')) - Number(keys.has('KeyA'))
    const forward = Number(keys.has('KeyW')) - Number(keys.has('KeyS'))
    if (right || forward) {
      // Only yaw affects walking. Looking up doesn't send the player into the ceiling.
      step.set(right, 0, -forward).normalize().applyAxisAngle(up, camera.rotation.y)
      move(camera.position, step.multiplyScalar(speed * seconds))
      targetHeight = eyeHeight + floorHeight(camera.position)
    }
    const climbing = camera.position.y !== targetHeight
    if (climbing) {
      const height = MathUtils.damp(camera.position.y, targetHeight, 14, seconds)
      camera.position.y = Math.abs(height - targetHeight) < 0.001 ? targetHeight : height
    }
    if (right || forward || turned || climbing) render()
    turned = false
    requestAnimationFrame(update)
  }
  requestAnimationFrame(update)
}

const { chairs, rearRiser } = hall
// Expand each footprint by the player's radius so we only need to check the centre.
const obstacles = [
  // The gaps between seats are too narrow to enter. Slide along one solid row.
  ...chairs.rows.map(({ x, firstZ, count }) => ({
    x, halfWidth: chairs.depth / 2 + playerRadius,
    start: firstZ - chairs.width / 2 - playerRadius,
    end: firstZ + (count - 1) * chairs.spacing + chairs.width / 2 + playerRadius,
  })),
  ...[-rearRiser.halfWidth, rearRiser.halfWidth].map(x => ({
    x, halfWidth: rearRiser.railWidth / 2 + playerRadius,
    start: rearRiser.startZ - rearRiser.railWidth / 2 - playerRadius,
    end: hall.halfLength,
  })),
]

function move(position: Vector3, step: Vector3) {
  const previousZ = position.z
  position.add(step)
  // Stop only the component that crossed an edge. Keep moving along the other axis.
  for (const { x, halfWidth, start, end } of obstacles) {
    if (position.x <= x - halfWidth || position.x >= x + halfWidth) continue
    if (position.z <= start || position.z >= end) continue
    if (previousZ <= start) position.z = start
    else if (previousZ >= end) position.z = end
    else position.x = x + Math.sign(position.x - x) * halfWidth
  }
  const { halfLength, halfWidth, stageFront, stageSteps, tread, treeRadius } = hall
  const limit = halfWidth - playerRadius
  position.x = MathUtils.clamp(position.x, -limit, limit)
  const stepsEdge = stageFront + stageSteps * tread
  position.z = MathUtils.clamp(position.z, stepsEdge + playerRadius, halfLength - playerRadius)
  const distance = Math.hypot(position.x, position.z)
  if (distance < treeRadius + playerRadius) {
    const scale = (treeRadius + playerRadius) / distance
    position.x *= scale
    position.z *= scale
  }
}

function floorHeight(position: Vector3) {
  if (Math.abs(position.x) >= rearRiser.halfWidth) return 0
  const tier = Math.ceil((position.z - rearRiser.startZ) / rearRiser.tierDepth)
  return MathUtils.clamp(tier, 0, rearRiser.tiers) * rearRiser.rise
}
