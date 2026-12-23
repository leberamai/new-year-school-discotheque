import { PerspectiveCamera, Scene, WebGLRenderer } from 'three'
import { buildHall } from './hall'
import { enableWalk } from './walk'
import { entranceZ, eyeHeight, halfWidth } from './layout'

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
camera.position.set(halfWidth - 0.5, eyeHeight, entranceZ)
camera.lookAt(0, 2.12, entranceZ + 1.9)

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
