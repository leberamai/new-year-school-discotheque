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
const garland = buildHall(scene)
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
function render() {
  renderer.render(scene, camera)
}

let lastFrame = 0
function preview(time: number) {
  if (time - lastFrame >= 50) {
    lastFrame = time
    garland.material.opacity = 0.72 + 0.28 * Math.cos(time / 420)
    render()
  }
  previewFrame = requestAnimationFrame(preview)
}
let previewFrame = requestAnimationFrame(preview)
const openMenu = showMenu(() => {
  cancelAnimationFrame(previewFrame)
  garland.material.opacity = 1
  render()
  resumeWalk()
})
const resumeWalk = setupWalk(canvas, camera, render, () => {
  previewFrame = requestAnimationFrame(preview)
  openMenu()
})
