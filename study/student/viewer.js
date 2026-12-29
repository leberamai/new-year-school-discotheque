import { DirectionalLight, HemisphereLight, PerspectiveCamera, WebGLRenderer } from 'three'
import { OrbitControls } from 'three/addons/controls/OrbitControls.js'
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js'
import { MeshoptDecoder } from 'three/addons/libs/meshopt_decoder.module.js'
import { studentMotion } from '../humanoit'
import { joint } from '../motion'

const renderer = new WebGLRenderer({ alpha: true, antialias: true })
document.body.prepend(renderer.domElement)
const camera = new PerspectiveCamera(30, 1, 0.01, 20)
const controls = new OrbitControls(camera, renderer.domElement)
controls.minDistance = 0.28
controls.maxDistance = 7
const loader = new GLTFLoader().setMeshoptDecoder(MeshoptDecoder)
async function load(element) {
  const { scene } = await loader.loadAsync('data:model/gltf-binary;base64,' + element.textContent)
  const scale = scene.getObjectByName('Student')?.scale.y ?? 1
  const dance = studentMotion(scene)
  const boots = scene.getObjectByName('Lace-up_boots')
  scene.position.y = (boots ? 0.033 : 0.026) * scale + 0.002
  for (const [x, y, z, color, intensity] of [[-3, 4, 4, 0xffeddb, 1.95], [3, 3, -2, 0xdceaff, 2.4]]) {
    const sun = new DirectionalLight(color, intensity)
    sun.position.set(x, y, z)
    scene.add(sun)
  }
  scene.add(new HemisphereLight(0xfff9f2, 0xe4eaff, 1.48))
  const chest = joint(scene, 'mixamorigSpine2')
  const head = joint(scene, 'mixamorigHead')
  const arms = ['Left', 'Right'].map(side => joint(scene, 'mixamorig' + side + 'Arm'))
  const elbows = ['Left', 'Right'].map(side => joint(scene, 'mixamorig' + side + 'ForeArm'))
  function stand() {
    dance(0, false)
    chest(0)
    head(0.03)
    arms.forEach((arm, i) => {
      arm(0.09, 0, i ? 0.54 : -0.54)
      elbows[i](-0.08, i ? 0.22 : -0.22)
    })
  }
  stand()
  const eye = scene.getObjectByName('Right_eye')?.geometry?.boundingBox
  const eyeHeight = eye ? (eye.min.y + eye.max.y) * 0.5 : 1.62
  return { scene, dance, stand, eyeHeight: eyeHeight * scale }
}

async function start() {
  const people = await Promise.all([...document.querySelectorAll('script[type="application/octet-stream"]')].map(load))
  document.querySelector('p').remove()
  const [models, views] = document.querySelectorAll('nav')
  const solo = people.length === 1
  models.hidden = solo
  views.hidden = false
  const groups = people.map(person => [person])
  const lineup = people.length > 4
  if (lineup) {
    const middle = Math.ceil(people.length/2)
    groups.push(people.slice(0,middle),people.slice(middle))
    controls.maxDistance = 30
  } else if (people.length > 2) groups.push(people.slice(0, 2))
  groups.push(people)
  let selected = solo ? 0 : groups.length-1, close = !solo && !lineup, dancing = false, elapsed = 0, dirty = true
  const count = () => groups[selected].length
  function frame() {
    camera.aspect = innerWidth / count() / innerHeight
    const y = solo ? (close ? 1.44 : 0.81) : (close ? 1.51 : 0.94)
    controls.target.set(0, y, 0)
    const distance = solo ? (close ? 1.18 : 3.96) : close ? (count() === 1 ? 1.62 : 1.49) : 4.5
    const fit = lineup ? (close ? 0.6 : dancing ? 0.53 : 0.33) : close ? 0.68 : 0.45
    camera.far = lineup ? 60 : 20
    camera.position.set(0, close ? 1.62 : 1.13, distance * Math.max(1, fit / camera.aspect))
    camera.updateProjectionMatrix()
    controls.update()
    Array.from(models.children).forEach((b, i) => b.setAttribute('aria-pressed', i === selected))
    Array.from(views.children).forEach((b, i) => b.setAttribute('aria-pressed', [close, !close, dancing][i]))
    dirty = true
  }
  Array.from(models.children).forEach((button, i) => button.onclick = () => {
    selected = i
    frame()
  })
  Array.from(views.children).forEach((button, i) => button.onclick = () => {
    if (i < 2) close = i === 0
    else {
      dancing = !dancing
      if (!dancing) people.forEach(person => person.stand())
      else close = false
    }
    frame()
  })
  window.onresize = () => {
    renderer.setPixelRatio(Math.min(2, devicePixelRatio))
    renderer.setSize(innerWidth, innerHeight)
    frame()
  }
  if (!solo && innerWidth < 650) selected = 1
  window.onresize()
  controls.addEventListener('change', () => { dirty = true })
  let previous = performance.now()
  renderer.setClearColor(0, 0)
  renderer.autoClear = false
  renderer.setAnimationLoop(now => {
    const dt = Math.min(0.1, (now - previous) / 1000)
    previous = now
    if (!dirty && !dancing) return
    dirty = false
    if (dancing) elapsed += dt
    renderer.clear()
    const width = innerWidth / count()
    for (let i = 0; i < count(); i++) {
      const person = groups[selected][i]
      if (dancing) person.dance(elapsed, false)
      const lift = close ? person.eyeHeight - (solo ? 1.54 : 1.62) : 0
      camera.position.y += lift
      renderer.setViewport(i * width, 0, width, innerHeight)
      renderer.render(person.scene, camera)
      camera.position.y -= lift
    }
  })
}
start().catch(error => {
  document.querySelector('p').textContent = 'Не удалось открыть модели. Проверьте поддержку WebGL 2.'
  console.error(error)
})
