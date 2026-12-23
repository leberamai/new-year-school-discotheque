import { PerspectiveCamera, Scene, WebGLRenderer } from 'three'
import { buildHall } from './hall'
import { enableWalk } from './walk'
import { eyeHeight, hall, hallScale } from './layout'

const canvas = document.querySelector('canvas')!
const context = canvas.getContext('webgl2', { antialias: true })
if (!context) {
  canvas.replaceWith('Для прогулки по залу нужен браузер с поддержкой WebGL 2.')
  throw new Error('WebGL 2 unavailable')
}

const renderer = new WebGLRenderer({ canvas, context })
const scene = new Scene()
buildHall(scene)
const camera = new PerspectiveCamera(62, 1, 0.04, 35)
camera.position.set(hall.halfWidth - 1.05 * hallScale, eyeHeight, hall.entranceZ)
camera.lookAt(0, 1.45, -2.55 * hallScale)

function resize() {
  renderer.setPixelRatio(Math.min(devicePixelRatio, 2))
  renderer.setSize(innerWidth, innerHeight, false)
  camera.aspect = innerWidth / innerHeight
  camera.updateProjectionMatrix()
  renderer.render(scene, camera)
}

window.addEventListener('resize', resize)
resize()
enableWalk(canvas, camera, () => renderer.render(scene, camera))
