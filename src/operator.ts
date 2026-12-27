import { Mesh, type Object3D, PointLight, Quaternion, SkinnedMesh, Sphere, Vector3 } from 'three'
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js'
import { MeshoptDecoder } from 'three/addons/libs/meshopt_decoder.module.js'
import { hall } from './layout'

// Apply a rotation in model space even when a Humanoit bone has local rest axes.
function joint(person: Object3D, name: string) {
  const bone = person.getObjectByName(name)
  if (!bone) return
  const rest = bone.quaternion.clone()
  const parent = bone.parent!.getWorldQuaternion(new Quaternion()).invert()
  const x = new Vector3(1, 0, 0).applyQuaternion(parent)
  const y = new Vector3(0, 1, 0).applyQuaternion(parent)
  const turn = new Quaternion()
  return (pitch: number, yaw = 0) => {
    bone.quaternion.setFromAxisAngle(y, yaw).multiply(turn.setFromAxisAngle(x, pitch)).multiply(rest)
  }
}

async function loadOperator() {
  const model = new URL('./operator.glb', import.meta.url).href
  const { scene: person } = await new GLTFLoader().setMeshoptDecoder(MeshoptDecoder).loadAsync(model)
  const { operatorSeat } = hall
  // The seated model is in metres, with the origin on the floor under the chair.
  const head = joint(person, 'mixamorigHead')
  const fingers: Array<(pitch: number) => void> = []
  const expressions: Array<(blink: number, glance: number) => void> = []
  for (const side of ['Left', 'Right']) {
    const finger = joint(person, 'mixamorig' + side + 'HandIndex1')
    if (finger) fingers.push(finger)
  }
  person.name = 'Music Operator'
  person.position.set(operatorSeat.x, operatorSeat.y, operatorSeat.z)
  person.rotation.y = Math.PI + operatorSeat.yaw
  person.traverse(part => {
    if (!(part instanceof Mesh)) return
    // One conservative local bound covers the seated pose and all head and hand motion.
    // Avoid skinning the 195k triangles when the player faces the stage.
    if (part instanceof SkinnedMesh) part.boundingSphere = new Sphere(new Vector3(0, 0.72, 0.2), 1)
    // Keep the silver hair and fabric readable above the laptop's pool of light.
    const material = part.material
    material.emissiveMap = material.map
    material.emissive.copy(material.color).multiplyScalar(0.085)
    if (material.vertexColors && !material.map) {
      // Three applies vertex colours to diffuse light only. Tint the fill as well.
      material.emissive.setScalar(0.18)
      material.onBeforeCompile = (shader: { fragmentShader: string }) => {
        shader.fragmentShader = shader.fragmentShader.replace('#include <emissivemap_fragment>',
          '#include <emissivemap_fragment>\ntotalEmissiveRadiance *= vColor.rgb;')
      }
    }
    const targets = part.morphTargetDictionary
    const weights = part.morphTargetInfluences
    if (!targets || !weights) return
    expressions.push((blink, glance) => {
      for (const side of ['Left', 'Right']) {
        if (targets['eyeBlink' + side] === undefined) continue
        weights[targets['eyeBlink' + side]] = blink
        weights[targets['eyeLookDown' + side]] = (1 - glance) * 0.54
        weights[targets['mouthSmile' + side]] = 0.09 + 0.2 * glance
        weights[targets['eyeSquint' + side]] = 0.13 * (1 - blink)
      }
    })
  })

  function updateOperator(seconds: number, beat: number) {
    if (!head) return
    // Occasionally glance up from the laptop towards the Dance Floor.
    const glance = Math.max(0, Math.cos(seconds * 0.46)) ** 4
    head(0.32 - 0.29 * glance + 0.018 * Math.sin(seconds * 1.8) + 0.045 * beat,
      (0.04 + 0.17 * glance) * Math.sin(seconds * 0.71))
    fingers.forEach((finger, i) => {
      const lift = Math.max(0, Math.sin(seconds * 3.4 + i * 2.7)) ** 5
      finger(-0.13 * lift * (1 - glance))
    })
    const phase = seconds % 9.7
    const blink = Math.max(0, 1 - Math.min(Math.abs(phase - 3), Math.abs(phase - 7.2)) / 0.11)
    for (const animate of expressions) animate(blink, glance)
  }
  return { scene: person, animate: updateOperator }
}

export function addMusicOperator(scene: Object3D) {
  const { desk } = hall
  const screen = new PointLight(0xdaeaff, 0.19, 1.1)
  screen.position.set(desk.x, desk.y + desk.height + 0.25, desk.z - 0.09)
  scene.add(screen)

  let operator: Awaited<ReturnType<typeof loadOperator>> | undefined
  const operatorReady = loadOperator().then(model => {
    scene.add(model.scene)
    operator = model
    return model
  }).catch(error => console.warn('Music Operator unavailable', error))

  function updateOperator(seconds: number, beat: number) {
    operator?.animate(seconds, beat)
  }
  return { updateOperator, operatorReady }
}
