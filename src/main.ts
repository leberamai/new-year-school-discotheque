import { PerspectiveCamera, Scene, WebGLRenderer } from 'three'
import { buildHall } from './hall'
import { showMenu } from './menu'
import { setupWalk } from './walk'
import { eyeHeight, hall, hallScale } from './layout'
import { setupMusic } from './sound'
import { addStudents } from './crowd'

const canvas = document.querySelector('canvas')!
const context = canvas.getContext('webgl2', { antialias: true })
if (!context) {
  canvas.replaceWith('Для прогулки по залу нужен браузер с поддержкой WebGL 2.')
  throw new Error('WebGL 2 unavailable')
}

const renderer = new WebGLRenderer({ canvas, context })
const scene = new Scene()
const { updateTree, updateSnow, updateLights, updateOperator, operatorReady } = buildHall(scene)
const { ready, updateStudents } = addStudents(scene)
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
updateTree(0, 0)
resize()

const audio = document.querySelector('audio')!
const updateMusic = setupMusic(audio, camera.position)

let walk: ReturnType<typeof setupWalk>
const hallReady = Promise.all([ready, operatorReady]).then(([students]) => {
  walk = setupWalk(canvas, camera, openMenu, students)
  scene.add(walk.cameraRig)
  renderer.render(scene, camera)
})
const { openMenu, updateMeters } = showMenu(hallReady, () => {
  walk.resume()
  renderer.render(scene, camera)
})

// Keep dancers at display cadence even when the Player stands still.
let lastFrame = 0
let music = updateMusic(0)
function animate(time: number) {
  if (walk?.update(time, music) || !audio.paused || time - lastFrame >= 50) {
    const deltaSeconds = Math.min(0.1, (time - lastFrame) / 1000)
    music = updateMusic(deltaSeconds)
    updateMeters(music.channels)
    updateLights(deltaSeconds, music.level)
    lastFrame = time
    updateSnow(time / 1000)
    updateTree(time / 1000, music.beat)
    updateOperator(time / 1000, music.beat)
    updateStudents(time / 1000, music.dance, audio.paused ? 0 : deltaSeconds, camera.position, walk?.seat)
    walk?.refreshChair()
    renderer.render(scene, camera)
  }
  requestAnimationFrame(animate)
}
requestAnimationFrame(animate)
