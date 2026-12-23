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
  function update(time: number) {
    const seconds = Math.min((time - lastTime) / 1000, 0.1)
    lastTime = time
    const right = Number(keys.has('KeyD')) - Number(keys.has('KeyA'))
    const forward = Number(keys.has('KeyW')) - Number(keys.has('KeyS'))
    if (right || forward) {
      // Only yaw affects walking. Looking up doesn't send the player into the ceiling.
      step.set(right, 0, -forward).normalize().applyAxisAngle(up, camera.rotation.y)
      camera.position.addScaledVector(step, speed * seconds)
      stayInHall(camera.position)
    }
    if (right || forward || turned) render()
    turned = false
    requestAnimationFrame(update)
  }
  requestAnimationFrame(update)
}

function stayInHall(position: Vector3) {
  const { halfLength, halfWidth, rearRiser, stageFront, stageSteps, tread, treeRadius } = hall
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

  const tier = Math.abs(position.x) < rearRiser.halfWidth
    ? Math.ceil((position.z - rearRiser.startZ) / rearRiser.tierDepth) : 0
  position.y = eyeHeight + MathUtils.clamp(tier, 0, rearRiser.tiers) * rearRiser.rise
}
