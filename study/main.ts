import {
  Mesh, PerspectiveCamera, PlaneGeometry, Scene, ShadowMaterial, SpotLight, type Vector3Tuple, WebGLRenderer,
} from 'three'
import { OrbitControls } from 'three/addons/controls/OrbitControls.js'
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js'
import { buildHall } from '../src/hall'
import { eyeHeight, hall } from '../src/layout'
import { dance, seated } from './motion'
import { compareStudents } from './variants'

const local = new URLSearchParams(location.search).has('humanoit')

async function start() {
  const loader = new GLTFLoader()
  if (local) document.querySelector('p')!.textContent = 'Загружаем локальную модель Humanoit…'
  const [woman, man] = await Promise.all([
    loader.loadAsync(new URL('./woman.glb', import.meta.url).href),
    loader.loadAsync(new URL('./man.glb', import.meta.url).href),
  ])
  const scene = new Scene()
  const { updateOperator, operatorReady } = buildHall(scene)
  const { x, z } = hall.chairs.rows[0][0]
  const fill = new SpotLight(0xffe1c9, 32, 7, 0.72, 0.8)
  fill.position.set(x + 3, 3.7, z - 1.4)
  fill.target.position.set(x + 0.8, 0.9, z + 0.45)
  fill.castShadow = true
  fill.shadow.mapSize.set(1024, 1024)
  const shadows = new Mesh(new PlaneGeometry(4, 5), new ShadowMaterial({ opacity: 0.45 }))
  shadows.position.set(x + 1.6, 0.003, z + 0.8)
  shadows.rotation.x = -Math.PI / 2
  shadows.receiveShadow = true
  shadows.renderOrder = 2
  scene.add(fill, fill.target, shadows, woman.scene, man.scene)
  for (const person of [woman, man]) person.scene.traverse(part => { part.castShadow = true })
  const move = dance(woman)
  woman.scene.position.setX(x + 1.45).setZ(z + 0.85)
  woman.scene.rotation.y = 2.25
  const sit = seated(man)
  man.scene.position.set(x + 0.274, 0.001, z)
  man.scene.rotation.y = Math.PI / 2

  const canvas = document.querySelector('canvas')!
  const renderer = new WebGLRenderer({ canvas, antialias: true })
  renderer.shadowMap.enabled = true
  const camera = new PerspectiveCamera(50, 1, 0.025, 35)
  const controls = new OrbitControls(camera, canvas)
  controls.minDistance = 0.25
  controls.maxDistance = 5
  const pause = document.querySelector<HTMLButtonElement>('#pause')!
  let activeView: HTMLButtonElement | undefined
  let needsFrame = true
  operatorReady.then(() => { needsFrame = true })
  controls.addEventListener('change', () => { needsFrame = true })
  let animateStudent: ((seconds: number, sitting: boolean) => void) | undefined
  let sitting = false
  if (local) {
    let avatar: typeof woman.scene
    const swap = document.createElement('button')
    swap.textContent = 'Поменять местами'
    pause.after(swap)
    function placeStudent() {
      if (!avatar) return
      woman.scene.visible = sitting
      man.scene.visible = !sitting
      avatar.position.x = sitting ? x + 0.015 : woman.scene.position.x
      avatar.position.z = sitting ? z : woman.scene.position.z
      avatar.rotation.y = sitting ? man.scene.rotation.y : woman.scene.rotation.y
      needsFrame = true
    }
    swap.onclick = () => {
      sitting = !sitting
      placeStudent()
      activeView?.click()
    }
    await compareStudents(loader, student => {
      avatar?.removeFromParent()
      avatar = student.scene
      animateStudent = student.animate
      scene.add(avatar)
      placeStudent()
    })
  }
  function addView(label: string, [dx, dy, dz]: Vector3Tuple, [tx, ty, tz]: Vector3Tuple, portrait = false) {
    const button = document.createElement('button')
    button.textContent = label
    button.setAttribute('aria-pressed', 'false')
    pause.before(button)
    button.onclick = () => {
      if (sitting && portrait) {
        camera.position.set(x + 0.7, 1.4, z - 0.26)
        controls.target.set(x, 1.23, z)
      } else {
        camera.position.set(x + dx, dy, z + dz)
        controls.target.set(x + tx, ty, z + tz)
      }
      controls.update()
      needsFrame = true
      activeView?.setAttribute('aria-pressed', 'false')
      button.setAttribute('aria-pressed', 'true')
      activeView = button
    }
    if (!activeView) button.click()
    return button
  }
  addView('Общий вид', [3.15, eyeHeight, -1.75], [0.86, 0.8, 0.46])
  addView('Танец', [3.1, 1.02, -1.08], [1.45, 0.77, 0.85])
  addView('Посадка', [0.36, 0.64, -2.38], [0.15, 0.69, 0])
  addView('Вблизи', [2.03, eyeHeight, 0.4], [1.45, 1.45, 0.85], true)
  const seat = hall.operatorSeat
  const dj = addView('Диджей', [seat.x - x - 0.34, seat.y + 1.4, seat.z - z - 1.06],
    [seat.x - x, seat.y + 1.16, seat.z - z - 0.2])
  if (new URLSearchParams(location.search).has('dj')) {
    await operatorReady
    dj.click()
  }

  function resize() {
    renderer.setPixelRatio(Math.min(devicePixelRatio, 2))
    renderer.setSize(innerWidth, innerHeight, false)
    camera.aspect = innerWidth / innerHeight
    camera.updateProjectionMatrix()
    needsFrame = true
  }
  resize()
  window.addEventListener('resize', resize)

  let paused = false
  let seconds = 0
  let previous = performance.now()
  pause.onclick = () => {
    paused = !paused
    pause.textContent = paused ? 'Пуск' : 'Пауза'
  }
  document.querySelector('nav')!.hidden = false
  document.querySelector('p')!.remove()
  renderer.setAnimationLoop(now => {
    if (!paused) seconds += (now - previous) / 1000
    previous = now
    if (paused && !needsFrame) return
    needsFrame = false
    if (woman.scene.visible) move(seconds)
    if (man.scene.visible) sit(seconds)
    animateStudent?.(seconds, sitting)
    updateOperator(seconds, 0)
    renderer.render(scene, camera)
  })
}

start().catch(error => {
  document.querySelector('p')!.textContent = local
    ? 'Не удалось открыть пробу. Проверьте private/characters/humanoit/student_01_woman.glb и поддержку WebGL 2.'
    : 'Не удалось открыть пробу. Проверьте загрузку моделей и поддержку WebGL 2.'
  console.error(error)
})
