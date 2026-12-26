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
const { garland, updateSnow, updateLights } = buildHall(scene)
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
updateLights(0, 0)
resize()

// Tap the existing player once. Track changes reuse the same audio element.
const audio = document.querySelector('audio')!
const bins = new Uint8Array(16)
let analyser: AnalyserNode | undefined
audio.addEventListener('playing', async () => {
  if (!window.AudioContext) return
  const context = new AudioContext()
  await context.resume()
  const source = context.createMediaElementSource(audio)
  source.connect(context.destination)
  analyser = context.createAnalyser()
  analyser.fftSize = 2048
  analyser.smoothingTimeConstant = 0.72
  source.connect(analyser)
}, { once: true })

const openMenu = showMenu(() => {
  garland.material.opacity = 1
  walk.resume()
  renderer.render(scene, camera)
})
const walk = setupWalk(canvas, camera, openMenu)
const menu = document.querySelector('main')!

// Keep the room moving at rest. Follow camera input at full frame rate.
let lastFrame = 0
let level = 0
function animate(time: number) {
  if (walk.update(time) || time - lastFrame >= 50) {
    analyser?.getByteFrequencyData(bins)
    const bass = bins.reduce((sum, value) => sum + value, 0) / (255 * bins.length)
    level += (bass - level) * (1 - Math.exp((lastFrame - time) / 125))
    updateLights(time / 1000, level)
    lastFrame = time
    updateSnow(time / 1000)
    if (!menu.hidden) garland.material.opacity = 0.72 + 0.28 * Math.cos(time / 420)
    renderer.render(scene, camera)
  }
  requestAnimationFrame(animate)
}
requestAnimationFrame(animate)
