import { PerspectiveCamera, Scene, WebGLRenderer } from 'three'
import { buildHall } from './hall'
import { showMenu } from './menu'
import { setupWalk } from './walk'
import { eyeHeight, hall, hallScale } from './layout'

const canvas = document.querySelector('canvas')!
const context = canvas.getContext('webgl2', { antialias: true })
if (!context) {
  canvas.replaceWith('Для прогулки по залу нужен браузер с поддержкой WebGL 2.')
  throw new Error('WebGL 2 unavailable')
}

const renderer = new WebGLRenderer({ canvas, context })
const scene = new Scene()
const { garland, updateSnow } = buildHall(scene)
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

const openMenu = showMenu(() => {
  garland.material.opacity = 1
  walk.resume()
  renderer.render(scene, camera)
})
const walk = setupWalk(canvas, camera, openMenu)
const menu = document.querySelector('main')!

// Keep snow moving in the menu and at rest. Follow camera input at full frame rate.
let lastFrame = 0
function animate(time: number) {
  if (walk.update(time) || time - lastFrame >= 50) {
    lastFrame = time
    updateSnow(time / 1000)
    if (!menu.hidden) garland.material.opacity = 0.72 + 0.28 * Math.cos(time / 420)
    renderer.render(scene, camera)
  }
  requestAnimationFrame(animate)
}
requestAnimationFrame(animate)
