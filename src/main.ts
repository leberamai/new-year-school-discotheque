import { PerspectiveCamera, Scene, WebGLRenderer } from 'three'
import { buildHall } from './hall'
import { showMenu } from './menu'
import { setupWalk } from './walk'
import { eyeHeight, hall, hallScale } from './layout'
import { setupMusic } from './sound'
import { addStudents } from './crowd'
import { students } from './students'

const loading = document.querySelector<HTMLElement>('#loading')!
const progress = loading.querySelector('progress')!
const status = loading.querySelector('div')!
const canvas = document.querySelector('canvas')!

async function start() {
  const context = canvas.getContext('webgl2', { antialias: true })
  if (!context) {
    progress.hidden = true
    status.textContent = 'Для прогулки по залу нужен браузер с поддержкой WebGL 2.'
    return
  }
  const renderer = new WebGLRenderer({ canvas, context })
  const scene = new Scene()
  const camera = new PerspectiveCamera(62, 1, 0.04, 35)
  camera.position.set(hall.halfWidth - 1.05 * hallScale, eyeHeight, hall.entranceZ)
  camera.lookAt(0, 1.45, -2.55 * hallScale)
  const audio = document.querySelector('audio')!
  const menu = showMenu(() => walk.resume())
  const { updateTree, updateSnow, updateLights, updateOperator, operatorReady } = buildHall(scene)
  // Students, the Music Operator, sound, the saved Playlist and the first frame.
  progress.max = students.length + 4
  progress.value = 0
  function loaded() { progress.value++ }
  const [crowd, updateMusic] = await Promise.all([
    addStudents(scene, loaded), setupMusic(audio, camera.position).then(update => { loaded(); return update }),
    operatorReady.then(loaded), menu.playlistReady.then(loaded),
  ])
  const walk = setupWalk(canvas, camera, menu.openMenu, crowd.present)
  scene.add(walk.cameraRig)
  function resize() {
    renderer.setPixelRatio(Math.min(devicePixelRatio, 2))
    renderer.setSize(innerWidth, innerHeight, false)
    camera.aspect = innerWidth / innerHeight
    camera.updateProjectionMatrix()
  }

  status.textContent = 'Готовим зал…'
  updateLights(0, 0)
  updateTree(0, 0)
  updateOperator(0, 0)
  await renderer.compileAsync(scene, camera)
  // Draw both ends behind the opaque loader. This also uploads meshes and
  // textures outside the entrance view, including the operator at the desk.
  const preview = new PerspectiveCamera(90, 2, 0.04, 35)
  renderer.setSize(256, 128, false)
  for (const z of [-10, 10]) {
    preview.position.set(0, 2, z)
    preview.lookAt(0, 2, 0)
    renderer.render(scene, preview)
  }
  resize()
  window.addEventListener('resize', resize)
  renderer.render(scene, camera)
  // Wait for the GPU without blocking the loading screen on a synchronous finish.
  const fence = context.fenceSync(context.SYNC_GPU_COMMANDS_COMPLETE, 0)
  context.flush()
  do {
    await new Promise(requestAnimationFrame)
  } while (fence && context.clientWaitSync(fence, 0, 0) === context.TIMEOUT_EXPIRED)
  if (fence) context.deleteSync(fence)
  loaded()
  menu.ready(crowd.setEnabled)

  // Keep dancers at display cadence even when the Player stands still.
  let lastFrame = performance.now()
  let music = updateMusic(0, crowd.present.length > 0)
  let playing = false
  audio.addEventListener('playing', () => { playing = true })
  audio.addEventListener('loadstart', () => { playing = false })
  audio.addEventListener('pause', () => { playing = false })
  function animate(time: number) {
    if (walk.update(time, music) || playing || time - lastFrame >= 50) {
      const deltaSeconds = Math.min(0.1, (time - lastFrame) / 1000)
      music = updateMusic(deltaSeconds, crowd.present.length > 0)
      menu.updateMeters(music.channels)
      updateLights(deltaSeconds, music.level)
      lastFrame = time
      updateSnow(time / 1000)
      updateTree(time / 1000, music.beat)
      updateOperator(time / 1000, music.beat)
      crowd.updateStudents(time / 1000, music.dance, playing ? deltaSeconds : 0, camera.position, walk.seat)
      walk.refreshChair()
      renderer.render(scene, camera)
    }
    requestAnimationFrame(animate)
  }
  requestAnimationFrame(animate)
}

start().catch(error => {
  console.error(error)
  progress.hidden = true
  status.textContent = 'Не удалось загрузить зал.'
  const retry = document.querySelector<HTMLButtonElement>('#enter')!
  retry.hidden = false
  retry.textContent = 'Попробовать снова'
  retry.onclick = () => location.reload()
})
