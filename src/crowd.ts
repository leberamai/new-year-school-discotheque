import { Mesh, MeshPhongMaterial, MeshBasicMaterial, PlaneGeometry, SkinnedMesh, Sphere, Vector3, type Object3D } from 'three'
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js'
import { MeshoptDecoder } from 'three/addons/libs/meshopt_decoder.module.js'
import { students, type Student } from './students'
import { glow } from './surfaces'
import { joint } from './joint'

function prepare(root: Object3D) {
  // The exports include the barefoot origin and an optional scaled parent.
  const scale = root.getObjectByName('Student')?.scale.y ?? 1
  let sole = 0
  root.traverse(part => {
    if (!(part instanceof Mesh)) return
    sole = Math.min(sole, part.geometry.boundingBox.min.y)
    // A single conservative bound covers the whole pose, including bent limbs.
    if (part instanceof SkinnedMesh) part.boundingSphere = new Sphere(new Vector3(0, 0.88, 0), 1.12)
    const { color, map, side, name, transparent, opacity, alphaTest, vertexColors } = part.material
    const material = new MeshPhongMaterial({
      color, map, side, name, transparent, opacity, alphaTest, vertexColors, specular: 0x12121c,
    })
    part.material = material
    if (part.name === 'Baked_hair_cards') {
      material.depthWrite = false
      material.alphaTest = 0.01
      part.renderOrder = 3
    }
    if (material.name === 'leg' || material.name === 'sleeves') {
      material.polygonOffset = true
      material.polygonOffsetFactor = -1
      material.polygonOffsetUnits = -12
    }
    // Cool window light and a softer warm fill from the opposite wall.
    material.onBeforeCompile = shader => {
      shader.fragmentShader = shader.fragmentShader.replace('#include <opaque_fragment>', `
        vec3 surface = normal * mat3(viewMatrix);
        float windowLight = max(0.0, dot(surface, vec3(-0.86, 0.48, 0.16)));
        float warmLight = max(0.0, dot(surface, vec3(0.78, 0.54, -0.32)));
        outgoingLight += diffuseColor.rgb * (0.037 + windowLight * vec3(0.09, 0.14, 0.26)
                                                 + warmLight * vec3(0.15, 0.085, 0.06));
        #include <opaque_fragment>
      `)
    }
  })
  root.position.y = 0.002 - sole * scale
}

function motion(root: Object3D, student: Student) {
  const bone = (name: string) => root.getObjectByName('mixamorig' + name)!
  const rotate = (name: string) => joint(root, 'mixamorig' + name)
  const hips = bone('Hips')
  const rest = hips.position.clone()
  const spine = rotate('Spine1')
  const chest = rotate('Spine2')
  const head = rotate('Head')
  const sides = ['Left', 'Right'].map(side => ({
    sign: side === 'Left' ? 1 : -1,
    thigh: rotate(side + 'UpLeg'),
    knee: rotate(side + 'Leg'),
    ankle: rotate(side + 'Foot'),
    arm: rotate(side + 'Arm'),
    elbow: rotate(side + 'ForeArm'),
    hand: rotate(side + 'Hand'),
  }))

  // Both knees bend symmetrically, so one ankle gives the pelvis correction.
  const foot = bone('LeftFoot')
  const point = new Vector3()
  // Measure the correction in the hips' parent space, including scaled students.
  const anklePosition = () => hips.parent!.worldToLocal(foot.getWorldPosition(point))
  const planted = anklePosition().clone()

  function bendLegs(bend: number, shin = 1.08 * bend) {
    for (const { thigh, knee, ankle } of sides) {
      thigh(-bend)
      knee(bend + shin)
      ankle(-shin)
    }
    hips.position.copy(rest)
    const current = anklePosition()
    hips.position.y += planted.y - current.y
    if (student.activity !== 'sit') hips.position.z += planted.z - current.z
  }

  if (student.activity === 'sit') {
    bendLegs(student.bend, 0.03)
    for (const { sign, arm, elbow, hand } of sides) {
      arm(-0.18, 0, -sign * 0.53)
      elbow(0.15, -sign * 0.79)
      hand(-0.18)
    }
    return (seconds: number) => {
      const turn = Math.sin(seconds * 1.2)
      spine(0.07, 0.03 * turn)
      head(-0.16, 0.16 * turn)
    }
  }

  if (student.activity === 'chat') {
    bendLegs(0.04)
    return (seconds: number) => {
      const turn = Math.sin(seconds * 1.2)
      spine(0.02, 0.07 * turn)
      head(0.07 * Math.sin(3 * seconds), -0.1 * turn)
      for (const { sign, arm, elbow } of sides) {
        const gesture = Math.max(0, sign * turn)
        arm(0.06 - 0.19 * gesture, 0, -sign * 0.51)
        elbow(-0.17 - 0.88 * gesture, -sign * 0.32)
      }
    }
  }

  return (seconds: number) => {
    const phase = seconds * Math.PI * 2
    const sway = Math.sin(phase)
    bendLegs(0.19 - 0.12 * Math.cos(2 * phase))
    spine(0.035, 0.16 * sway, -0.12 * sway)
    chest(0, 0.1 * Math.cos(phase))
    head(0.055 * Math.sin(phase * 2) - 0.05, -0.13 * sway)
    for (const { sign, arm, elbow, hand } of sides) {
      const reach = sign * Math.sin(phase - 0.5)
      arm(-0.32 - 0.25 * reach, -sign * 0.18, sign * (0.34 * reach - 0.17))
      elbow(-0.6 - 0.45 * reach, -sign * 0.6)
      hand(0.13)
    }
  }
}

export function addStudents(scene: Object3D) {
  const loader = new GLTFLoader().setMeshoptDecoder(MeshoptDecoder)
  const animations: Array<(seconds: number) => void> = []
  const shadow = new Mesh(new PlaneGeometry(1.25, 0.85).rotateX(-Math.PI / 2),
    new MeshBasicMaterial({ map: glow(), color: 0x080411, transparent: true, opacity: 0.78, depthWrite: false }))
  shadow.renderOrder = 2
  async function place(student: Student, i: number) {
    const { id, x, z, yaw, activity } = student
    const url = new URL(`./students/student_${id}.glb`, import.meta.url)
    const { scene: root } = await loader.loadAsync(url.href)
    prepare(root)
    const animate = motion(root, student)
    root.position.x = x
    root.position.z = z
    root.rotation.y = yaw
    const update = (seconds: number) => animate(seconds + i * 0.37)
    update(0)
    animations.push(update)
    if (activity !== 'sit') {
      const contact = shadow.clone()
      contact.position.set(x, 0.005, z)
      contact.rotation.y = yaw
      scene.add(contact)
    }
    scene.add(root)
    return student
  }

  const ready = Promise.all(students.map((student, i) =>
    place(student, i).catch(error => console.warn('Student unavailable', student.id, error))
  )).then(results => results.filter(student => student !== undefined))

  function updateStudents(seconds: number) {
    for (const animate of animations) animate(seconds)
  }
  return { ready, updateStudents }
}
